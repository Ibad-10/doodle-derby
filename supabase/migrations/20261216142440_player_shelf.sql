create table public.creatures (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 120),
  data jsonb not null check (octet_length(data::text) < 1500000),
  has_glb boolean not null default false,
  saved timestamptz not null default now(),
  updated timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.creatures enable row level security;
revoke all on public.creatures from anon, authenticated;
grant select, insert, update, delete on public.creatures to authenticated;

create policy "own creatures: read" on public.creatures for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own creatures: add" on public.creatures for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own creatures: change" on public.creatures for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own creatures: remove" on public.creatures for delete to authenticated
  using ((select auth.uid()) = user_id);

-- The game keeps 24 on a shelf. This stops a script from filling the database.
create function public.creature_limit() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.creatures c where c.user_id = new.user_id and c.id <> new.id) >= 60 then
    raise exception 'shelf is full';
  end if;
  return new;
end $$;
revoke execute on function public.creature_limit() from public, anon, authenticated;
create trigger creature_limit before insert on public.creatures for each row execute function public.creature_limit();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clay', 'clay', false, 4194304, array['model/gltf-binary']);
create policy "own clay: read" on storage.objects for select to authenticated
  using (bucket_id = 'clay' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own clay: add" on storage.objects for insert to authenticated
  with check (bucket_id = 'clay' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own clay: change" on storage.objects for update to authenticated
  using (bucket_id = 'clay' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'clay' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own clay: remove" on storage.objects for delete to authenticated
  using (bucket_id = 'clay' and (storage.foldername(name))[1] = (select auth.uid())::text);
