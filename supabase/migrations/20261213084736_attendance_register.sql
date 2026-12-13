-- Only new sessions participate in the register.
alter table attendance_private.sessions
 add column session_type text check(session_type in ('official','test')),
 add column staff_submitted_at timestamptz,
 add column staff_submitted_by uuid;
alter table attendance_private.sessions alter column session_type set default 'official';
alter table attendance_private.records
 add column class_snapshot text, add column student_id_snapshot text,
 add column role_snapshot text, add column position_snapshot text,
 add column manual boolean not null default false,
 add constraint staff_mark check(not manual or status in ('Present','Absent'));
create index register_scope on attendance_private.sessions(group_id,session_type,opened);

create or replace function attendance_private.manages(g uuid) returns boolean
language sql stable set search_path='' as $$
 select public.is_member() and (
   exists(select from public.platform_roles where user_id=auth.uid() and role='admin')
   or (public.is_super_admin() and (g is null or club_private.executive() or exists(
    select from public.club_groups where id=g and teacher_id=auth.uid())))
   or exists(select from public.group_students gs join public.club_groups c on gs.group_id=c.id
    where gs.group_id=g and gs.user_id=auth.uid() and gs.leader and c.state='active'))
$$;

create or replace function attendance_private.students(scope_id uuid)
returns table(id uuid) language sql stable set search_path='' as $$
 select p.id from public.profiles p join public.memberships m on m.user_id=p.id
 join public.platform_roles r on r.user_id=p.id join auth.users u on u.id=p.id
 where p.status='active' and m.status='active' and u.email_confirmed_at is not null and r.role<>'admin'
 and (scope_id is null or (r.office is null and
  (exists(select from public.club_groups where id=scope_id and teacher_id=p.id)
   or exists(select from public.group_students where group_id=scope_id and user_id=p.id))))
$$;

create function attendance_private.freeze_identity() returns trigger
language plpgsql set search_path='' as $$
declare g uuid;
begin
 select group_id into g from attendance_private.sessions where id=new.session_id;
 select p.class_name,p.student_id,pr.role='super_admin' or exists(
   select from public.club_groups where teacher_id=p.id and state<>'archived'),
   pr.office,(select string_agg(concat_ws(' ',c.title,c.title_zh),' · ' order by c.title)
   from club_private.member_positions mp join public.committee_positions c on c.id=mp.position_id
   where mp.member_id=p.id and c.active)
 into new.class_snapshot,new.student_id_snapshot,new.manual,new.role_snapshot,new.position_snapshot
 from public.profiles p join public.platform_roles pr on pr.user_id=p.id where p.id=new.student;
 -- A school account may lack a student number and one or both profile names.
 new.name_en:=coalesce(new.name_en,new.name_zh,'Member '||left(new.student::text,8));
 new.name_zh:=coalesce(new.name_zh,new.name_en);
 new.role_snapshot:=coalesce(new.role_snapshot,case when new.manual then 'teach'
   when exists(select from public.group_students where user_id=new.student and group_id=g and leader) then 'leader'
   when new.position_snapshot is not null then 'positioned' else 'member' end);
 return new;
end $$;
create trigger freeze_identity before insert on attendance_private.records
 for each row execute function attendance_private.freeze_identity();

-- Refuse new executive/group conflicts. Leave pre-existing conflicts for review.
create function club_private.check_executive_group() returns trigger
language plpgsql security definer set search_path='' as $$
declare person uuid;
begin
 if tg_table_name='platform_roles' then
   if new.office is null then return new; end if;
   person:=new.user_id;
 elsif tg_table_name='club_groups' then
   if new.state='archived' then return new; end if;
   person:=new.teacher_id;
 else
   person:=new.user_id;
 end if;
 if person is null then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(person::text,1721));
 if exists(select from public.platform_roles where user_id=person and office is not null)
   and (exists(select from public.club_groups where teacher_id=person and state<>'archived')
    or exists(select from public.group_students where user_id=person)) then
   raise exception 'Hand over the group before assigning an executive office.';
 end if;
 return new;
end $$;
create trigger executive_office after insert or update of office on public.platform_roles
 for each row execute function club_private.check_executive_group();
create trigger executive_teacher after insert or update of teacher_id,state on public.club_groups
 for each row execute function club_private.check_executive_group();
create trigger executive_student after insert or update of user_id,group_id on public.group_students
 for each row execute function club_private.check_executive_group();

create function public.attendance_open_test(p_id uuid,p_group uuid,p_title text,p_minutes integer,p_expected integer)
returns text language plpgsql security definer set search_path='' as $$
declare code text;
begin
 code:=public.attendance_open(p_id,p_group,p_title,p_minutes,p_expected);
 if code is null then
   if exists(select from attendance_private.sessions where id=p_id and session_type='test') then return null; end if;
   raise exception 'Session unavailable';
 end if;
 update attendance_private.sessions set session_type='test' where id=p_id;
 return code;
end $$;

create function attendance_private.roll(p_id uuid,live boolean) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('student',student,'revision',revision,'en',name_en,'zh',name_zh,
 'sid',student_id_snapshot,'school',class_snapshot,'role',role_snapshot,'positions',position_snapshot,
 'manual',manual,'status',coalesce(status,case when live or manual then 'Waiting' else 'Absent' end))
 order by case role_snapshot when 'president' then 0 when 'vice_president' then 1 when 'teach' then 2
 when 'leader' then 3 when 'positioned' then 4 else 5 end,student_id_snapshot,name_en,student),'[]'::jsonb)
 from attendance_private.records where session_id=p_id and not exempted
$$;

create or replace function public.attendance_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s attendance_private.sessions; live boolean; manager boolean; mine attendance_private.records;
begin
 if not public.is_member() then raise exception 'Session unavailable'; end if;
 select * into s from attendance_private.sessions where id=p_id;
 if not found then raise exception 'Session unavailable'; end if;
 live:=least(s.expires,s.closed)>statement_timestamp();
 manager:=attendance_private.manages(s.group_id);
 select * into mine from attendance_private.records where session_id=p_id and student=auth.uid() and not exempted;
 if not manager and (mine.student is null or (live and not attendance_private.in_scope(s.group_id))) then raise exception 'Session unavailable'; end if;
 return jsonb_build_object('id',s.id,'title',s.title,'group_name',s.group_name,'group_id',s.group_id,'live',live,'manager',manager,
 'session_type',s.session_type,'staff_submitted_at',s.staff_submitted_at,'manual',mine.manual,
 'opened',s.opened,'ends',least(s.expires,s.closed),'server_now',statement_timestamp(),
 'roster',case when manager then attendance_private.roll(p_id,live) end,
 'personal',case when mine.student is null then null else coalesce(mine.status,case when live or mine.manual then 'Waiting' else 'Absent' end) end,
 'checked_at',mine.checked_at);
end $$;

-- Serialize edits with check-in and close. All row revisions are checked in the same transaction.
create function public.attendance_edit(p_id uuid,p_rows jsonb,p_reason text default '',p_submit boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare s attendance_private.sessions; r attendance_private.records; item record; live boolean; prev text;
begin
 select * into s from attendance_private.sessions where id=p_id for update;
 if not found or not attendance_private.manages(s.group_id) then raise exception 'Teach access required'; end if;
 live:=least(s.expires,s.closed)>clock_timestamp();
 if p_rows is null or jsonb_array_length(p_rows)<1 or p_submit is null or
   (select count(distinct x->>'student') from jsonb_array_elements(p_rows) x)<>jsonb_array_length(p_rows)
   then raise exception 'Invalid selection'; end if;
 if p_submit and (s.staff_submitted_at is not null or jsonb_array_length(p_rows) <>
   (select count(*) from attendance_private.records where session_id=p_id and manual and not exempted))
   then raise exception 'Staff roster changed'; end if;
 if (not live and not p_submit and nullif(trim(p_reason),'') is null) or length(p_reason)>500 then
   raise exception 'Enter a correction reason.'; end if;
 for item in select * from jsonb_to_recordset(p_rows) x(student uuid,revision int,status text) loop
  select * into r from attendance_private.records where session_id=p_id and student=item.student and not exempted for update;
  if not found or r.revision is distinct from item.revision then raise exception 'Record changed. Refresh and try again.'; end if;
  if item.status is null or item.status not in ('Present','Absent','Late') or (r.manual and item.status='Late')
   or (p_submit and not r.manual) or (not p_submit and r.manual and s.staff_submitted_at is null)
   then raise exception 'Invalid mark or staff submission required.'; end if;
  prev:=coalesce(r.status,case when live or r.manual then 'Waiting' else 'Absent' end);
  if prev=item.status then continue; end if;
  insert into attendance_private.audit(session_id,actor,student,action,previous,replacement,reason)
   values(p_id,auth.uid(),item.student,'correct',prev,item.status,case when p_submit then 'Staff attendance' else trim(p_reason) end);
  update attendance_private.records set status=item.status,revision=revision+1 where session_id=p_id and student=item.student;
 end loop;
 if p_submit then
   update attendance_private.sessions set staff_submitted_at=clock_timestamp(),staff_submitted_by=auth.uid() where id=p_id;
 end if;
 update public.attendance_signals set revision=revision+1 where session_id=p_id;
end $$;

create or replace function public.attendance_correct(p_id uuid,p_student uuid,p_revision integer,p_status text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if exists(select from attendance_private.sessions where id=p_id and least(expires,closed)>clock_timestamp()) then
  raise exception 'Close check-in before correcting the roster.';
 end if;
 perform public.attendance_edit(p_id,jsonb_build_array(jsonb_build_object('student',p_student,'revision',p_revision,'status',p_status)),p_reason);
end $$;

-- Clients send the last seen version to poll metadata without refetching unchanged cells.
create function public.attendance_register(p_group uuid,p_type text,p_from date,p_until date,
 p_versions jsonb default '{}',p_export uuid[] default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not attendance_private.manages(p_group) or p_type not in ('test','official') or p_until<p_from then
   raise exception 'Invalid scope or date range'; end if;
 with source as (
 select s.id,s.title,s.opened,least(s.expires,s.closed)>statement_timestamp() as live,
   a.revision,s.staff_submitted_at is not null or not exists(
    select from attendance_private.records where session_id=s.id and manual and not exempted) as submitted
 from attendance_private.sessions s join public.attendance_signals a on a.session_id=s.id
 where s.group_id is not distinct from p_group and s.session_type=p_type
   and s.opened >= p_from::timestamp at time zone 'Asia/Kuala_Lumpur'
   and s.opened < (p_until+1)::timestamp at time zone 'Asia/Kuala_Lumpur'
   and (p_export is null or s.id=any(p_export))
 ), versions as (select *,revision::text||live::text as version from source)
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'opened',opened,'live',live,'submitted',submitted,
 'version',version,'roster',case when p_export is not null or (p_versions->>id::text) is distinct from version
 then attendance_private.roll(id,live) end) order by opened desc,id),'[]'::jsonb)
 into result from versions where p_export is null or (not live and submitted);
 if p_export is not null and (cardinality(p_export)=0 or jsonb_array_length(result)<>cardinality(p_export)) then
  raise exception 'Close sessions and submit staff attendance before exporting.';
 end if;
 return result;
end $$;

revoke all on all functions in schema attendance_private from public,anon,authenticated;
revoke all on function public.attendance_register(uuid,text,date,date,jsonb,uuid[]),
 public.attendance_edit(uuid,jsonb,text,boolean), public.attendance_open_test(uuid,uuid,text,integer,integer) from public,anon;
grant execute on function public.attendance_register(uuid,text,date,date,jsonb,uuid[]),
 public.attendance_edit(uuid,jsonb,text,boolean), public.attendance_open_test(uuid,uuid,text,integer,integer) to authenticated;
create or replace function public.attendance_check(p_id uuid,p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s attendance_private.sessions; r attendance_private.records; stamp timestamptz; blind bytea;
begin
 perform pg_advisory_xact_lock_shared(245619,1);
 if not public.is_member() then raise exception 'Active membership required'; end if;
 select * into s from attendance_private.sessions where id=p_id for update;
 if not found or not attendance_private.in_scope(s.group_id) or (s.session_type is null and attendance_private.staff(auth.uid())) then raise exception 'Session unavailable'; end if;
 select * into r from attendance_private.records where session_id=p_id and student=auth.uid() and not exempted and not manual for update;
 if not found then raise exception 'Session unavailable'; end if;
 if r.checked_at is not null then return jsonb_build_object('status',r.status,'checked_at',r.checked_at); end if;
 if r.status is not null then return jsonb_build_object('error','Attendance has already been marked.'); end if;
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

create or replace function public.attendance_list(p_history boolean default false,p_page integer default 0)
returns table(id uuid,title text,group_name text,opened timestamptz,ends timestamptz,personal text)
language sql stable security definer set search_path='' as $$
 select s.id,case when s.session_type='test' then '[TEST] ' else '' end||s.title,s.group_name,s.opened,least(s.expires,s.closed),
 case when r.student is null then null else coalesce(r.status,case when p_history and not r.manual then 'Absent' else 'Waiting' end) end
 from attendance_private.sessions s left join attendance_private.records r on r.session_id=s.id and r.student=auth.uid() and not r.exempted
 where public.is_member() and (least(s.expires,s.closed)<=statement_timestamp())=p_history
 and (case when p_history then attendance_private.manages(s.group_id) or r.student is not null else attendance_private.manages(s.group_id) or (r.student is not null and attendance_private.in_scope(s.group_id)) end)
 order by s.opened desc,s.id limit 21 offset (20*greatest(0,p_page)::bigint)
$$;

create or replace function public.attendance_summary() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('total',count(*),'attended',count(*) filter(where status in ('Present','Late')),
 'late',count(*) filter(where status='Late')) from attendance_private.records r join attendance_private.sessions s on s.id=r.session_id
 where s.session_type is distinct from 'test' and public.is_member() and r.student=auth.uid() and not r.exempted and (not r.manual or r.status is not null) and least(s.expires,s.closed)<=statement_timestamp()
$$;

create or replace function public.attendance_panel(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare detail jsonb; changes jsonb;
begin
 detail:=public.attendance_detail(p_id);
 if not (detail->>'manager')::boolean then return detail; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc),'[]'::jsonb) into changes from (
  select a.id,a.at_time,a.reason,a.previous,a.replacement,r.name_en,r.name_zh,p.display_name as actor
  from attendance_private.audit a join attendance_private.records r on r.session_id=a.session_id and r.student=a.student
  join public.profiles p on p.id=a.actor where a.session_id=p_id and a.action='correct' order by a.id desc
 ) x;
 if (detail->>'live')::boolean then
  detail:=detail || jsonb_build_object('code',
    (select attendance_private.display_code(s.secret,s.code_seed)
     from attendance_private.sessions s where s.id=p_id));
 end if;
 return detail || jsonb_build_object('corrections',changes,'generation',
  (select count(*) from attendance_private.audit where session_id=p_id and action='rotate'));
end$$;

create or replace function club_private.exclude_attendance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with exempted as (
    update attendance_private.records r set exempted = true
    from attendance_private.sessions s
    where s.session_type is null and r.session_id = s.id and r.student = new.user_id and not r.exempted
      and r.checked_at is null and r.status is null
      and least(s.closed, s.expires) > clock_timestamp()
    returning r.session_id
  )
  update public.attendance_signals set revision = revision + 1
  where session_id in (select session_id from exempted);
  return new;
end
$$;

create or replace function public.v2_board(p_section text, p_page integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  items jsonb := '[]';
  manage boolean := club_v2.can_manage();
  root boolean := public.is_super_admin();
  row_offset bigint := greatest(p_page,0)::bigint*20;
  attended bigint := 0;
begin
  if p_section='privacy' then
    if not public.is_active_user() then raise exception 'Verified active account required.' using errcode = '42501'; end if;
    select coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at desc,x.id), '[]') into items from (
      select r.id,r.kind,r.description,r.status,r.reply,r.updated_at,r.requester=auth.uid() as mine,
        case when root and r.requester<>auth.uid() then u.display_name end as requester,
        case when root and r.requester<>auth.uid() then u.student_id end as requester_student_id
      from club_v2.requests r join public.profiles u on u.id=r.requester
      where r.requester=auth.uid() or root
      order by r.updated_at desc,r.id limit 21 offset row_offset
    ) x;
    return jsonb_build_object('items',items,'manage',root);
  end if;
  if not public.is_member() then raise exception 'Active club membership is required.' using errcode = '42501'; end if;
  if p_section='polls' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.closed, x.closes_at desc,x.id), '[]') into items from (
      select p.id,p.question,p.options,p.closes_at,p.closed or p.closes_at<=statement_timestamp() as closed,
        manage and (p.author=auth.uid() or root) as can_close,
        exists(select from club_v2.responses where poll_id=p.id and member=auth.uid()) as responded
      from club_v2.polls p order by 5,p.closes_at desc,p.id limit 21 offset row_offset
    ) x;
  elsif p_section='tasks' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.due_at desc,x.id), '[]') into items from (
      select t.id,t.title,t.description,t.due_at,t.completed_at,t.cancelled,t.due_at<=statement_timestamp() as overdue,u.display_name as assignee,
        t.assignee=auth.uid() as mine, manage and (t.author=auth.uid() or root) as can_manage
      from club_v2.tasks t join public.profiles u on u.id=t.assignee
      where t.assignee=auth.uid() or (manage and (t.author=auth.uid() or root))
      order by t.due_at desc,t.id limit 21 offset row_offset
    ) x;
  elsif p_section='rewards' then
    select count(*) into attended from attendance_private.records r
    join attendance_private.sessions s on s.id=r.session_id
    where s.session_type is distinct from 'test' and r.student=auth.uid() and r.status in ('Present','Late') and least(s.expires,s.closed)<=statement_timestamp();
  else raise exception 'Unknown section.';
  end if;
  return jsonb_build_object('items',items,'manage',manage,'attendance',attended,'points',attended*10);
end $$;
