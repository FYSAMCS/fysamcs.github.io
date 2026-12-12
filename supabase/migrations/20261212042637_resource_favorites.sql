create table public.resource_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  resource_id uuid not null references public.learning_resources(id) on delete cascade,
  primary key (user_id, resource_id)
);

alter table public.resource_favorites enable row level security;
revoke all on public.resource_favorites from public, anon, authenticated;
create index resource_favorites_resource_id on public.resource_favorites(resource_id);

create function public.resource_library_with_favorites(
  p_search text, p_page integer, p_id uuid, p_favorites_only boolean
)
returns jsonb language sql stable security definer set search_path = '' as $$
  with page as (
    select r.id, r.group_id, g.name as group_name, r.title, r.description,
      r.url, r.filename, r.revision, r.updated_at,
      public.announcement_can_publish(r.group_id) as can_manage,
      f.resource_id is not null as is_favorite
    from public.learning_resources r
    left join public.club_groups g on g.id = r.group_id
    left join public.resource_favorites f on f.resource_id = r.id and f.user_id = auth.uid()
    where auth.uid() is not null and not r.withdrawn and public.resource_can_read(r.group_id)
      and (p_id is null or r.id = p_id)
      and (p_favorites_only is not true or f.resource_id is not null)
      and (p_id is not null or strpos(
        lower(r.title || ' ' || r.description || ' ' || coalesce(r.filename, '')),
        lower(left(btrim(coalesce(p_search, '')), 120))
      ) > 0)
    order by r.updated_at desc, r.id desc
    limit 21 offset case when p_id is null then greatest(p_page, 0)::bigint * 20 else 0 end
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(to_jsonb(p) order by p.updated_at desc, p.id desc) from page p), '[]'::jsonb),
    'can_publish_club', public.announcement_can_publish(null),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.name, g.id)
      from public.club_groups g where public.announcement_can_publish(g.id)), '[]'::jsonb)
  );
$$;

create function public.resource_set_favorite(p_id uuid, p_favorite boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  perform pg_advisory_xact_lock_shared(245619, 1);
  if actor is null or not public.is_member() then
    raise exception 'Active membership required' using errcode = '42501';
  end if;
  if p_id is null or p_favorite is null then
    raise exception 'Resource and favorite state required' using errcode = '22023';
  end if;

  if p_favorite then
    if not exists (
      select from public.learning_resources r
      where r.id = p_id and not r.withdrawn and public.resource_can_read(r.group_id)
    ) then
      raise exception 'Resource unavailable' using errcode = '42501';
    end if;
    insert into public.resource_favorites(user_id, resource_id)
    values (actor, p_id)
    on conflict (user_id, resource_id) do nothing;
  else
    delete from public.resource_favorites where user_id = actor and resource_id = p_id;
  end if;
end;
$$;

revoke all on function public.resource_library_with_favorites(text, integer, uuid, boolean),
  public.resource_set_favorite(uuid, boolean) from public, anon, authenticated;
grant execute on function public.resource_library_with_favorites(text, integer, uuid, boolean),
  public.resource_set_favorite(uuid, boolean) to authenticated;
