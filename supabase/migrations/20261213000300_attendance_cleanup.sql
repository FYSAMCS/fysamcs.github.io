-- Only service_role may consume a short-lived, account-bound preview after Auth reauthentication.
create table attendance_private.clear_requests (
 token uuid primary key default gen_random_uuid(), actor uuid not null, target uuid,
 sessions uuid[] not null, revisions integer[] not null, records bigint not null,
 created_at timestamptz not null default clock_timestamp(), attempted boolean not null default false
);
create index clear_actor on attendance_private.clear_requests(actor,created_at);
create table attendance_private.clear_log(
 actor uuid not null, at_time timestamptz default clock_timestamp(), sessions integer not null, records bigint not null
);
revoke all on attendance_private.clear_requests,attendance_private.clear_log from public,anon,authenticated;

create function attendance_private.clear_allowed(person uuid,target uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(select from public.platform_roles r join public.memberships m using(user_id)
 join public.profiles p on p.id=r.user_id join auth.users u on u.id=p.id
 where r.user_id=person and m.status='active' and p.status='active' and u.email_confirmed_at is not null
 and (r.role='super_admin' or (r.role='admin' and target is not null)))
$$;
create function attendance_private.clear_set(target uuid)
returns table(ids uuid[],versions integer[],n bigint) language sql stable set search_path='' as $$
 select array_agg(s.id order by s.id),array_agg(a.revision order by s.id),
 sum((select count(*) from attendance_private.records where session_id=s.id))::bigint
 from attendance_private.sessions s join public.attendance_signals a on a.session_id=s.id
 where s.session_type='test' and least(s.closed,s.expires)<=statement_timestamp()
 and (target is null or s.id=target)
$$;
create function public.attendance_clear_preview(p_target uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare batch record; ticket uuid;
begin
 if not attendance_private.clear_allowed(auth.uid(),p_target) then raise exception 'Not authorized'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,1722));
 delete from attendance_private.clear_requests where created_at<clock_timestamp()-interval '10 minutes';
 if (select count(*) from attendance_private.clear_requests where actor=auth.uid())>=10 then raise exception 'Too many attempts. Try again later.'; end if;
 select * into batch from attendance_private.clear_set(p_target);
 if batch.ids is null then raise exception 'No closed test sessions.'; end if;
 insert into attendance_private.clear_requests(actor,target,sessions,revisions,records)
 values(auth.uid(),p_target,batch.ids,batch.versions,batch.n) returning token into ticket;
 return jsonb_build_object('token',ticket,'sessions',cardinality(batch.ids),'records',batch.n);
end $$;

-- Claim before checking a password. Each failure needs a fresh preview.
create function public.attendance_clear_claim(p_actor uuid,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text,1722));
 if (select count(*) from attendance_private.clear_requests where actor=p_actor and attempted and created_at>clock_timestamp()-interval '10 minutes')>=5 then return false; end if;
 update attendance_private.clear_requests set attempted=true where token=p_token and actor=p_actor and not attempted
 and created_at>clock_timestamp()-interval '2 minutes' and attendance_private.clear_allowed(p_actor,target);
 return found;
end $$;

create function public.attendance_clear_verified(p_actor uuid,p_token uuid)
returns void language plpgsql security definer set search_path='' as $$
declare ticket attendance_private.clear_requests; batch record; ids uuid[];
begin
 perform pg_advisory_xact_lock_shared(245619,1);
 select * into ticket from attendance_private.clear_requests where token=p_token and actor=p_actor and attempted
 and created_at>clock_timestamp()-interval '2 minutes' for update;
 if not found or not attendance_private.clear_allowed(p_actor,ticket.target) then raise exception 'Expired or unauthorized'; end if;
 ids:=ticket.sessions;
 perform 1 from attendance_private.sessions where id=any(ids) order by id for update;
 select * into batch from attendance_private.clear_set(ticket.target);
 if batch.ids is distinct from ids or batch.versions is distinct from ticket.revisions or batch.n is distinct from ticket.records
 then raise exception 'Selection changed'; end if;
 delete from attendance_private.throttle where kind='session' and bucket=any(ids);
 delete from attendance_private.event_sessions where session_id=any(ids);
 delete from attendance_private.audit where session_id=any(ids);
 delete from attendance_private.records where session_id=any(ids);
 delete from public.attendance_signals where session_id=any(ids);
 delete from attendance_private.sessions where id=any(ids) and session_type='test' and least(closed,expires)<=statement_timestamp();
 insert into attendance_private.clear_log(actor,sessions,records) values(p_actor,cardinality(ids),ticket.records);
 delete from attendance_private.clear_requests where token=p_token;
end $$;
revoke all on all functions in schema attendance_private from public,anon,authenticated;
revoke all on function public.attendance_clear_preview(uuid),public.attendance_clear_claim(uuid,uuid),
 public.attendance_clear_verified(uuid,uuid) from public,anon,authenticated;
grant execute on function public.attendance_clear_preview(uuid) to authenticated;
grant execute on function public.attendance_clear_claim(uuid,uuid),public.attendance_clear_verified(uuid,uuid) to service_role;
