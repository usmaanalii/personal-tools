-- A single owner-only Sites deployment authenticates the visitor, then forwards
-- a separate application credential. Its digest is provisioned out of band.
create table public.prototype_workset__sync (
  singleton boolean primary key default true check (singleton),
  key_digest text not null check (key_digest ~ '^[0-9a-f]{64}$'),
  revision bigint not null default 0 check (revision >= 0),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  updated_at timestamptz not null default now()
);

create table public.prototype_workset__workouts (
  id text primary key check (length(id) between 1 and 256),
  source text not null check (source in ('local', 'imported')),
  record jsonb not null check (
    jsonb_typeof(record) = 'object' and record ?& array['id','source','date','title','exercises']
    and record->'id' = to_jsonb(id) and record->'source' = to_jsonb(source)
    and jsonb_typeof(record->'exercises') = 'array'
  ),
  workout_date text generated always as (record->>'date') stored not null,
  title text generated always as (record->>'title') stored not null,
  purpose text generated always as (record->>'purpose') stored,
  gym_id text generated always as (nullif(record->>'gymId','')) stored,
  exercise_count integer generated always as (jsonb_array_length(record->'exercises')) stored,
  position integer not null default 0,
  updated_at timestamptz not null default now()
);

create index prototype_workset_workouts_by_date
  on public.prototype_workset__workouts (source, workout_date desc);

alter table public.prototype_workset__sync enable row level security;
alter table public.prototype_workset__workouts enable row level security;
revoke all on public.prototype_workset__sync, public.prototype_workset__workouts from public, anon, authenticated;
-- No API role can provision a deployment, read the digest or rotate the key.
grant select (singleton, revision, settings, updated_at),
      update (revision, settings, updated_at) on public.prototype_workset__sync to anon;
grant select, delete, insert (id, source, record, position),
      update (record, position, updated_at) on public.prototype_workset__workouts to anon;

create policy workset_server on public.prototype_workset__sync
  for all to anon
  using (key_digest = (select encode(sha256(convert_to(
    nullif(nullif(current_setting('request.headers', true),'')::jsonb->>'x-workset-key',''),
    'UTF8')), 'hex')))
  with check (key_digest = (select encode(sha256(convert_to(
    nullif(nullif(current_setting('request.headers', true),'')::jsonb->>'x-workset-key',''),
    'UTF8')), 'hex')));

-- Historical source rows are immutable from the app. Setup corrections live in settings.
create policy workset_read on public.prototype_workset__workouts for select to anon
  using (exists (select 1 from public.prototype_workset__sync where singleton));
create policy workset_add on public.prototype_workset__workouts for insert to anon
  with check (source = 'local' and exists (select 1 from public.prototype_workset__sync where singleton));
create policy workset_edit on public.prototype_workset__workouts for update to anon
  using (source = 'local' and exists (select 1 from public.prototype_workset__sync where singleton))
  with check (source = 'local' and exists (select 1 from public.prototype_workset__sync where singleton));
create policy workset_restore on public.prototype_workset__workouts for delete to anon
  using (source = 'local' and exists (select 1 from public.prototype_workset__sync where singleton));

create function public.prototype_workset__read()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'revision', s.revision,
    'data', case when s.revision = 0 then null else
      s.settings || jsonb_build_object('workouts', coalesce((
        select jsonb_agg(w.record order by w.position, w.id)
        from public.prototype_workset__workouts w where w.source = 'local'
      ), '[]'::jsonb)) end
  ) from public.prototype_workset__sync s where s.singleton
$$;

create function public.prototype_workset__save(expected_revision bigint, payload jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  next_revision bigint;
begin
  if jsonb_typeof(payload->'workouts') is distinct from 'array'
     or jsonb_typeof(payload->'planState') is distinct from 'object'
     or jsonb_typeof(payload->'gyms') is distinct from 'array'
     or jsonb_typeof(payload->'machines') is distinct from 'array'
     or payload ? 'sync' then
    raise exception using errcode = '22023', message = 'Invalid Workset archive';
  end if;
  -- The revision check locks the sole record for this transaction. A stale
  -- device must reconcile instead of silently overwriting a later workout.
  update public.prototype_workset__sync
    set settings = payload - 'workouts', revision = revision + 1, updated_at = now()
    where singleton and revision = expected_revision returning revision into next_revision;
  if not found then
    raise exception using errcode = 'PT409', message = 'Workset revision changed';
  end if;

  insert into public.prototype_workset__workouts as w (id, source, record, position)
    select item->>'id', 'local', item, idx::integer
    from jsonb_array_elements(payload->'workouts') with ordinality as entries(item, idx)
    on conflict (id) do update
    set record = excluded.record, position = excluded.position, updated_at = now()
    where w.record is distinct from excluded.record or w.position <> excluded.position;
  delete from public.prototype_workset__workouts w where w.source = 'local'
    and not exists (
      select 1 from jsonb_array_elements(payload->'workouts') entry where entry->>'id' = w.id
    );
  return jsonb_build_object('revision',next_revision);
end
$$;
revoke all on function public.prototype_workset__read(), public.prototype_workset__save(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.prototype_workset__read(), public.prototype_workset__save(bigint,jsonb) to anon;
