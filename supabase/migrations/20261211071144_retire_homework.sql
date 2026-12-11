-- Preserve assignment, submission, score and attachment history for database
-- administrators. Revoke access for old clients and the old attachment worker.
do $$
declare
  relation regclass;
  api_function regprocedure;
  job_id bigint;
begin
  for relation in
    select c.oid::regclass
    from pg_class c
    where c.relnamespace='public'::regnamespace and c.relname in (
      'assignments', 'assignment_targets', 'assignment_recipients',
      'assignment_reviews', 'assignment_review_events', 'assignment_audit_events',
      'assignment_attachments', 'submission_drafts', 'submission_versions',
      'homework_schedules', 'homework_comments', 'homework_preferences',
      'homework_grading_tools', 'hw_recipient_status', 'marking_assignments',
      'marking_entries'
    )
  loop
    execute format('revoke all on table %s from public, anon, authenticated, service_role', relation);
  end loop;

  for api_function in
    select p.oid::regprocedure
    from pg_proc p
    where p.pronamespace='public'::regnamespace and p.prokind='f'
      and (starts_with(p.proname,'hw_') or starts_with(p.proname,'markings_')
        or p.proname in ('class_homework_list', 'class_homework_summary',
          'daily_queue', 'daily_list', 'daily_due', 'daily_publish'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', api_function);
  end loop;

  if to_regnamespace('markings_private') is not null then
    execute 'revoke usage on schema markings_private from public, anon, authenticated, service_role';
    execute 'revoke execute on all functions in schema markings_private from public, anon, authenticated, service_role';
  end if;

  if to_regclass('cron.job') is not null then
    for job_id in
      select jobid from cron.job where jobname in (
        'microhub-homework-publish', 'microhub-homework-expire',
        'microhub-homework-storage-cleanup'
      )
    loop
      perform cron.alter_job(job_id, active := false);
    end loop;
  end if;
end $$;

-- Roster changes must no longer edit the archived recipients and targets.
alter table public.group_students disable trigger homework_group_departure;
alter table public.platform_roles disable trigger homework_super_admin;
alter table public.club_groups disable trigger homework_teacher;
