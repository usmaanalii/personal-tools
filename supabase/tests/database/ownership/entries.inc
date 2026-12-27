create table public.prototype_reading_lab__entries (
  id integer primary key,
  user_id uuid not null,
  note text not null
);

revoke all on public.prototype_reading_lab__entries from public, anon, authenticated, service_role;
grant select, insert, update on public.prototype_reading_lab__entries to authenticated;
alter table public.prototype_reading_lab__entries enable row level security;

create policy own_entries on public.prototype_reading_lab__entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create function public.prototype_reading_lab__save_entry(entry_id integer, owner_id uuid, content text)
returns setof public.prototype_reading_lab__entries
language sql security invoker set search_path = ''
as $$
  update public.prototype_reading_lab__entries
  set user_id = owner_id, note = content
  where id = entry_id
  returning *;
$$;

revoke all on function public.prototype_reading_lab__save_entry(integer, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.prototype_reading_lab__save_entry(integer, uuid, text)
  to authenticated;
