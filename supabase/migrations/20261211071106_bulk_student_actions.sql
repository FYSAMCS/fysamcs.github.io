create function public.review_memberships(p_ids uuid[], p_approve boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare item uuid;
begin
  if cardinality(p_ids) not between 1 and 100 or p_ids is null then raise exception 'Select 1 to 100 students.'; end if;
  for item in select distinct id from unnest(p_ids) id order by id loop
    perform public.review_membership(item,p_approve);
  end loop;
end $$;

create function public.club_change_members(p_rows jsonb,p_action text,p_value text,p_positions uuid[],p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare item record;
begin
  if jsonb_array_length(p_rows) not between 1 and 100 or p_rows is null then raise exception 'Select 1 to 100 students.'; end if;
  if p_action not in ('remove','restore','suspend','resume','identity','position') or p_action is null then raise exception 'Invalid action'; end if;
  for item in select x.id,x.version from jsonb_to_recordset(p_rows) x(id uuid,version text) order by x.id loop
    if p_action='position' then
      perform public.club_set_member_positions(item.id,item.version,p_positions,p_reason);
    else
      perform public.club_member_change(item.id,item.version,p_action,p_value,p_reason);
    end if;
  end loop;
end $$;

create function public.group_change_students(p_group uuid,p_revision integer,p_action text,p_ids uuid[])
returns uuid language plpgsql security invoker set search_path='' as $$
declare item uuid; expected integer:=p_revision;
begin
  if cardinality(p_ids) not between 1 and 100 or p_ids is null then raise exception 'Select 1 to 100 students.'; end if;
  if p_action not in ('assign','remove','promote','demote') or p_action is null then raise exception 'Invalid action'; end if;
  for item in select distinct id from unnest(p_ids) id order by id loop
    perform public.group_change(p_action=>p_action,p_group=>p_group,p_revision=>expected,p_person=>item);
    expected:=expected+1;
  end loop;
  return p_group;
end $$;

create function public.attendance_correct_students(p_id uuid,p_rows jsonb,p_status text,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare item record;
begin
  if jsonb_array_length(p_rows) not between 1 and 100 or p_rows is null then raise exception 'Select 1 to 100 students.'; end if;
  for item in select x.student,x.revision from jsonb_to_recordset(p_rows) x(student uuid,revision integer) order by x.student loop
    perform public.attendance_correct(p_id,item.student,item.revision,p_status,p_reason);
  end loop;
end $$;

create function public.v2_assign_students(p_id uuid,p_assignees uuid[],p_title text,p_description text,p_due timestamptz)
returns void language plpgsql security invoker set search_path='' as $$
declare item uuid;
begin
  if cardinality(p_assignees) not between 1 and 100 or p_assignees is null then raise exception 'Select 1 to 100 students.'; end if;
  for item in select distinct id from unnest(p_assignees) id order by id loop
    perform public.v2_assign(md5(p_id::text || item::text)::uuid,item,p_title,p_description,p_due);
  end loop;
end $$;

revoke all on function public.review_memberships(uuid[],boolean),
  public.club_change_members(jsonb,text,text,uuid[],text),
  public.group_change_students(uuid,integer,text,uuid[]),
  public.attendance_correct_students(uuid,jsonb,text,text),
  public.v2_assign_students(uuid,uuid[],text,text,timestamptz) from public,anon;
grant execute on function public.review_memberships(uuid[],boolean),
  public.club_change_members(jsonb,text,text,uuid[],text),
  public.group_change_students(uuid,integer,text,uuid[]),
  public.attendance_correct_students(uuid,jsonb,text,text),
  public.v2_assign_students(uuid,uuid[],text,text,timestamptz) to authenticated;
