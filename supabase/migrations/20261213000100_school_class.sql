-- Keep class_name as the backwards-compatible canonical display code.
alter table public.profiles add column school_year text, add column class_stream text,
 add column class_number smallint;

create function club_private.normalize_class() returns trigger
language plpgsql set search_path='' as $$
declare code text;
begin
 code := translate(replace(replace(upper(regexp_replace(new.class_name,'[[:space:]]','','g')),'文商','AC'),'理','S'),'初高一二三','JS123');
 if code ~ '^J[123](0?[1-9]|1[0-5])$' then
   new.class_number := substring(code,3)::smallint;
   new.class_stream := null;
   new.class_name := left(code,2)||lpad(new.class_number::text,2,'0');
 elsif code ~ '^S[123](S0?[1-4]|AC(0?[1-9]|1[0-5]))$' then
   new.class_stream := case when substring(code,3,1)='S' then 'S' else 'AC' end;
   new.class_number := substring(code,3+length(new.class_stream))::smallint;
   new.class_name := left(code,2)||new.class_stream||new.class_number;
 else
   if current_user='authenticated' and new.class_name is distinct from old.class_name then
     raise exception 'Select a valid class.';
   end if;
   new.school_year:=null; new.class_stream:=null; new.class_number:=null;
   return new;
 end if;
 new.school_year := left(code,2);
 return new;
end $$;
create trigger normalize_class before insert or update of class_name on public.profiles
 for each row execute function club_private.normalize_class();
update public.profiles set class_name=class_name where class_name<>'';
