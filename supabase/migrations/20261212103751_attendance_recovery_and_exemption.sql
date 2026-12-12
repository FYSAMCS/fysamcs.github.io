-- A fresh seed reconstructs the current code without storing it as text.
-- Historical sessions have only a digest until an authorized manager rotates.
alter table attendance_private.sessions add column code_seed bytea;
alter table attendance_private.records add column exempted boolean not null default false;

create function attendance_private.display_code(session_secret bytea, code_seed bytea)
returns text language sql immutable strict set search_path = '' as $$
  with code_bytes as (select extensions.hmac(code_seed, session_secret, 'sha256') as bytes)
  select lpad(((get_byte(bytes, 0)::bigint * 16777216 + get_byte(bytes, 1) * 65536
    + get_byte(bytes, 2) * 256 + get_byte(bytes, 3)) % 1000000)::text, 6, '0')
  from code_bytes
$$;

create function attendance_private.staff(person uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from public.platform_roles where user_id = person and role in ('admin', 'super_admin')
  ) or exists (
    select from public.club_groups where teacher_id = person and state <> 'archived'
  )
$$;

create function attendance_private.students(scope_id uuid)
returns table(id uuid) language sql stable set search_path = '' as $$
  select p.id from public.profiles p
  join public.memberships m on m.user_id = p.id
  join auth.users u on u.id = p.id
  where p.status = 'active' and m.status = 'active' and u.email_confirmed_at is not null
  and not attendance_private.staff(p.id)
  and (scope_id is null or exists (
    select from public.group_students s where s.group_id = scope_id and s.user_id = p.id
  ))
$$;

revoke all on function attendance_private.display_code(bytea,bytea),
  attendance_private.staff(uuid), attendance_private.students(uuid) from public, anon, authenticated;

-- Preserve past attendance and any receipt already earned during a live session.
with exempted as (
  update attendance_private.records r set exempted = true
  from attendance_private.sessions s
  where s.id = r.session_id and least(s.expires, s.closed) > clock_timestamp()
    and r.checked_at is null and r.status is null and attendance_private.staff(r.student)
  returning r.session_id
)
update public.attendance_signals set revision = revision + 1
where session_id in (select session_id from exempted);

create or replace function club_private.exclude_attendance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with exempted as (
    update attendance_private.records r set exempted = true
    from attendance_private.sessions s
    where r.session_id = s.id and r.student = new.user_id and not r.exempted
      and r.checked_at is null and r.status is null
      and least(s.closed, s.expires) > clock_timestamp()
    returning r.session_id
  )
  update public.attendance_signals set revision = revision + 1
  where session_id in (select session_id from exempted);
  return new;
end
$$;

create or replace trigger attendance_promotion after update of role on public.platform_roles
for each row when (new.role in ('admin', 'super_admin') and old.role = 'member')
execute function club_private.exclude_attendance();

create or replace function public.attendance_scopes() returns table(id uuid,name text,students bigint)
language sql stable security definer set search_path='' as $$
 select g.id,g.name,(select count(*) from attendance_private.students(g.id))
 from (select null::uuid id,'Big class'::text name union all
  select c.id,c.name from public.club_groups c where c.state='active') g
 where attendance_private.manages(g.id) order by g.id nulls first
$$;

create or replace function public.attendance_open(p_id uuid,p_group uuid,p_title text,p_minutes integer,p_expected integer)
returns text language plpgsql security definer set search_path='' as $$
declare code text; pepper bytea; next_seed bytea; opened_at timestamptz; n integer; prior attendance_private.sessions;
begin
 perform pg_advisory_xact_lock_shared(245619,1);
 if not attendance_private.manages(p_group) then raise exception 'Teach access required'; end if;
 if p_group is not null then
  perform 1 from public.club_groups where id=p_group and attendance_private.manages(p_group) and state='active' for share;
  if not found then raise exception 'Group unavailable'; end if;
 end if;
 if p_title is null or length(trim(p_title)) not between 1 and 120 or p_minutes is null or p_minutes not between 1 and 120 then
  raise exception 'Enter a title and a duration from 1 to 120 minutes.';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,1701));
 select * into prior from attendance_private.sessions where id=p_id;
 if found then
  if prior.creator=auth.uid() and prior.group_id is not distinct from p_group then return null; end if;
  raise exception 'Session unavailable';
 end if;
 pepper:=extensions.gen_random_bytes(32);
 next_seed:=extensions.gen_random_bytes(32);
 code:=attendance_private.display_code(pepper,next_seed);
 opened_at:=clock_timestamp();
 insert into attendance_private.sessions(id,title,group_id,group_name,creator,opened,expires,secret,digest,code_seed)
 values(p_id,trim(p_title),p_group,(select name from public.club_groups where id=p_group),
 auth.uid(),opened_at,opened_at+make_interval(mins=>p_minutes),pepper,
 extensions.hmac(convert_to(code,'UTF8'),pepper,'sha256'),next_seed);
 insert into attendance_private.records(session_id,student,name_en,name_zh)
 select p_id,p.id,coalesce(nullif(p.name_en,''),nullif(p.display_name,''),p.student_id),
 coalesce(nullif(p.name_zh,''),nullif(p.name_en,''),nullif(p.display_name,''),p.student_id)
 from attendance_private.students(p_group) s join public.profiles p on p.id=s.id;
 get diagnostics n=row_count;
 if n is distinct from p_expected then raise exception 'Audience changed. Check the count again.'; end if;
 insert into public.attendance_signals(session_id) values(p_id);
 insert into attendance_private.audit(session_id,actor,action) values(p_id,auth.uid(),'open');
 return code;
end$$;

create or replace function public.attendance_control(p_id uuid,p_action text) returns text
language plpgsql security definer set search_path='' as $$
declare s attendance_private.sessions; code text; next_hash bytea; next_seed bytea;
begin
 select * into s from attendance_private.sessions where id=p_id for update;
 if not found or not attendance_private.manages(s.group_id) then raise exception 'Teach access required'; end if;
 if least(s.expires,s.closed)<=clock_timestamp() then
  if p_action='close' then return null; end if;
  raise exception 'Check-in has ended.';
 end if;
 if p_action='rotate' then
  loop
   next_seed:=extensions.gen_random_bytes(32);
   code:=attendance_private.display_code(s.secret,next_seed);
   next_hash:=extensions.hmac(convert_to(code,'UTF8'),s.secret,'sha256');
   exit when next_hash<>s.digest;
  end loop;
  update attendance_private.sessions set digest=next_hash,code_seed=next_seed where id=p_id;
 elsif p_action='close' then
  update attendance_private.sessions set closed=clock_timestamp(),code_seed=null where id=p_id;
 else raise exception 'Invalid action'; end if;
 insert into attendance_private.audit(session_id,actor,action) values(p_id,auth.uid(),p_action);
 update public.attendance_signals set revision=revision+1 where session_id=p_id;
 return code;
end$$;

create or replace function public.attendance_check(p_id uuid,p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s attendance_private.sessions; r attendance_private.records; stamp timestamptz; blind bytea;
begin
 perform pg_advisory_xact_lock_shared(245619,1);
 if not public.is_member() then raise exception 'Active membership required'; end if;
 select * into s from attendance_private.sessions where id=p_id for update;
 if not found or not attendance_private.in_scope(s.group_id) or attendance_private.staff(auth.uid()) then raise exception 'Session unavailable'; end if;
 select * into r from attendance_private.records where session_id=p_id and student=auth.uid() and not exempted for update;
 if not found then raise exception 'Session unavailable'; end if;
 if r.checked_at is not null then return jsonb_build_object('status',r.status,'checked_at',r.checked_at); end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,1702));
 stamp:=clock_timestamp();
 if least(s.expires,s.closed)<=stamp then return jsonb_build_object('error','Check-in has ended.'); end if;
 if exists(select from attendance_private.throttle where
  (kind='account' and bucket=auth.uid() and start_at>stamp-interval '5 minutes' and failures>=5)
  or (kind='session' and bucket=p_id and start_at>stamp-interval '1 minute' and failures>=40)) then
  return jsonb_build_object('error','Too many attempts. Try again later.');
 end if;
 -- Blind both fixed-length digests before comparison.
 blind:=extensions.gen_random_bytes(32);
 if p_code is null or p_code !~ '^[0-9]{6}$' or extensions.hmac(s.digest,blind,'sha256')<>
   extensions.hmac(extensions.hmac(convert_to(p_code,'UTF8'),s.secret,'sha256'),blind,'sha256') then
  insert into attendance_private.throttle as t values('account',auth.uid(),stamp,1),('session',p_id,stamp,1)
  on conflict(kind,bucket) do update set
   failures=case when t.start_at<=stamp-(case when t.kind='session' then interval '1 minute' else interval '5 minutes' end) then 1 else t.failures+1 end,
   start_at=case when t.start_at<=stamp-(case when t.kind='session' then interval '1 minute' else interval '5 minutes' end) then stamp else t.start_at end;
  return jsonb_build_object('error','Invalid check-in code.');
 end if;
 update attendance_private.records set status='Present',checked_at=stamp,revision=revision+1 where session_id=p_id and student=auth.uid();
 update public.attendance_signals set revision=revision+1 where session_id=p_id;
 return jsonb_build_object('status','Present','checked_at',stamp);
end$$;

create or replace function public.attendance_correct(p_id uuid,p_student uuid,p_revision integer,p_status text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare s attendance_private.sessions; r attendance_private.records;
begin
 select * into s from attendance_private.sessions where id=p_id for update;
 if not found or not attendance_private.manages(s.group_id) then raise exception 'Teach access required'; end if;
 if least(s.expires,s.closed)>clock_timestamp() then raise exception 'Close check-in before correcting the roster.'; end if;
 if p_status is null or p_status not in ('Present','Late','Absent') or p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Choose a status and enter a reason.'; end if;
 select * into r from attendance_private.records where session_id=p_id and student=p_student and not exempted for update;
 if not found or r.revision is distinct from p_revision then raise exception 'Record changed. Refresh and try again.'; end if;
 if p_status=coalesce(r.status,'Absent') then return; end if;
 insert into attendance_private.audit(session_id,actor,student,action,previous,replacement,reason)
 values(p_id,auth.uid(),p_student,'correct',coalesce(r.status,'Absent'),p_status,trim(p_reason));
 update attendance_private.records set status=p_status,revision=revision+1 where session_id=p_id and student=p_student;
end$$;

create or replace function public.attendance_list(p_history boolean default false,p_page integer default 0)
returns table(id uuid,title text,group_name text,opened timestamptz,ends timestamptz,personal text)
language sql stable security definer set search_path='' as $$
 select s.id,s.title,s.group_name,s.opened,least(s.expires,s.closed),
 case when r.student is null then null else coalesce(r.status,case when p_history then 'Absent' else 'Waiting' end) end
 from attendance_private.sessions s left join attendance_private.records r on r.session_id=s.id and r.student=auth.uid() and not r.exempted
 where public.is_member() and (least(s.expires,s.closed)<=statement_timestamp())=p_history
 and (case when p_history then attendance_private.manages(s.group_id) or r.student is not null else attendance_private.in_scope(s.group_id) end)
 order by s.opened desc,s.id limit 21 offset (20*greatest(0,p_page)::bigint)
$$;

create or replace function public.attendance_summary() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('total',count(*),'attended',count(*) filter(where status in ('Present','Late')),
 'late',count(*) filter(where status='Late')) from attendance_private.records r join attendance_private.sessions s on s.id=r.session_id
 where public.is_member() and r.student=auth.uid() and not r.exempted and least(s.expires,s.closed)<=statement_timestamp()
$$;

create or replace function public.attendance_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s attendance_private.sessions; live boolean; manager boolean; mine attendance_private.records; roster jsonb;
begin
 if not public.is_member() then raise exception 'Session unavailable'; end if;
 select * into s from attendance_private.sessions where id=p_id;
 if not found then raise exception 'Session unavailable'; end if;
 live:=least(s.expires,s.closed)>statement_timestamp();
 manager:=attendance_private.manages(s.group_id);
 select * into mine from attendance_private.records where session_id=p_id and student=auth.uid() and not exempted;
 if live and not attendance_private.in_scope(s.group_id) or not live and not manager and mine.student is null then raise exception 'Session unavailable'; end if;
 if live or manager then
  select coalesce(jsonb_agg(jsonb_build_object('en',name_en,'zh',name_zh,'status',coalesce(status,case when live then 'Waiting' else 'Absent' end))
   || case when manager then jsonb_build_object('student',student,'revision',revision) else '{}'::jsonb end order by name_en,student),'[]'::jsonb)
   into roster from attendance_private.records where session_id=p_id and not exempted;
 end if;
 return jsonb_build_object('id',s.id,'title',s.title,'group_name',s.group_name,'live',live,'manager',manager,
 'opened',s.opened,'ends',least(s.expires,s.closed),'server_now',statement_timestamp(),'roster',roster,
 'personal',case when mine.student is null then null else coalesce(mine.status,case when live then 'Waiting' else 'Absent' end) end,
 'checked_at',mine.checked_at);
end$$;

create or replace function public.attendance_panel(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare detail jsonb; changes jsonb;
begin
 detail:=public.attendance_detail(p_id);
 if not (detail->>'manager')::boolean then return detail; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc),'[]'::jsonb) into changes from (
  select a.id,a.at_time,a.reason,a.previous,a.replacement,r.name_en,r.name_zh,p.display_name as actor
  from attendance_private.audit a join attendance_private.records r on r.session_id=a.session_id and r.student=a.student
  join public.profiles p on p.id=a.actor where a.session_id=p_id and a.action='correct' order by a.id desc limit 20
 ) x;
 if (detail->>'live')::boolean then
  detail:=detail || jsonb_build_object('code',
    (select attendance_private.display_code(s.secret,s.code_seed)
     from attendance_private.sessions s where s.id=p_id));
 end if;
 return detail || jsonb_build_object('corrections',changes,'generation',
  (select count(*) from attendance_private.audit where session_id=p_id and action='rotate'));
end$$;

create or replace function public.attendance_event(p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  event public.class_events;
  linked attendance_private.sessions;
  manager boolean;
begin
  select * into event from public.class_events where id = p_event;
  if not found or not attendance_private.in_scope(event.group_id) then
    raise exception 'Event check-in unavailable.';
  end if;
  manager := attendance_private.manages(event.group_id);
  select s.* into linked from attendance_private.event_sessions l
  join attendance_private.sessions s on s.id = l.session_id
  where l.event_id = p_event;

  if linked.id is not null then
    if manager or least(linked.expires, linked.closed) > statement_timestamp()
      or exists (select from attendance_private.records
        where session_id = linked.id and student = auth.uid() and not exempted) then
      return jsonb_build_object('session_id', linked.id);
    end if;
    return '{}'::jsonb;
  end if;
  if event.cancelled or not manager then return '{}'::jsonb; end if;
  return jsonb_build_object(
    'setup', jsonb_build_object('title', event.title,
      'class_name', (select name from public.club_groups where id = event.group_id),
      'revision', event.revision,
      'students', (select count(*) from attendance_private.students(event.group_id)))
  );
end
$$;
