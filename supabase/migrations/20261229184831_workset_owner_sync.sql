-- Personal Tools sign-in and the existing owner-only Site share one archive.
-- Provision the verified account and the original export out of band. Removing
-- the account revokes access without deleting the archive or touching Site sync.
alter table public.prototype_workset__sync
  add column owner_id uuid references auth.users (id) on delete set null,
  add column seed_gzip_base64 text;

grant select (singleton, revision, settings, updated_at, seed_gzip_base64),
      update (revision, settings, updated_at) on public.prototype_workset__sync to authenticated;
create policy workset_owner on public.prototype_workset__sync
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- These invoker functions and policies already restrict changes to local
-- workouts and require visibility of the singleton. Each role has its own
-- policy for that row. Neither can change the owner, key or source export.
grant select, delete, insert (id, source, record, position),
      update (record, position, updated_at) on public.prototype_workset__workouts to authenticated;
alter policy workset_read on public.prototype_workset__workouts to anon, authenticated;
alter policy workset_add on public.prototype_workset__workouts to anon, authenticated;
alter policy workset_edit on public.prototype_workset__workouts to anon, authenticated;
alter policy workset_restore on public.prototype_workset__workouts to anon, authenticated;
grant execute on function public.prototype_workset__read(),
  public.prototype_workset__save(bigint,jsonb) to authenticated;
