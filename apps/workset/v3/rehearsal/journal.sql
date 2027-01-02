-- Disposable rehearsal only. Never install over a provisioned archive.
begin;
lock table public.prototype_workset__sync, public.prototype_workset__workouts in share mode;
do $$
begin
  if exists (select from public.prototype_workset__sync)
     or exists (select from public.prototype_workset__workouts) then
    raise exception 'Requires an empty Workset database';
  end if;
end $$;

\if :{?workset_fixture}
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111');
insert into public.prototype_workset__sync(owner_id, key_digest, seed_gzip_base64)
  values ('11111111-1111-4111-8111-111111111111',
    encode(sha256(convert_to('synthetic-site','UTF8')), 'hex'), 'synthetic-gzip');
insert into public.prototype_workset__workouts(id, source, position, record)
  values ('gym-hero:7', 'imported', 2,
    '{"id":"gym-hero:7","source":"imported","date":"2025-01-01","title":"Pull","exercises":[]}');
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111"}';
select public.prototype_workset__save(0, :'workset_fixture') as legacy \gset
reset role;
\endif

revoke execute on function public.prototype_workset__save(bigint,jsonb) from public, anon, authenticated;
revoke insert, update, delete on public.prototype_workset__sync, public.prototype_workset__workouts
  from public, anon, authenticated;

create table if not exists public.workset_rehearsal_events (
  archive boolean not null default true
    references public.prototype_workset__sync(singleton) on delete restrict,
  scenario text not null,
  cursor_id bigint not null,
  operation jsonb not null,
  operation_id text generated always as (operation->>'id') stored not null,
  primary key (scenario, cursor_id),
  unique (scenario, operation_id)
);
alter table public.workset_rehearsal_events enable row level security;
revoke all on public.workset_rehearsal_events from public, anon, authenticated;

create schema if not exists workset_private;
revoke all on schema workset_private from public, anon, authenticated;
create table if not exists workset_private.validator (
  singleton boolean primary key default true check (singleton),
  token uuid not null default gen_random_uuid()
);
revoke all on workset_private.validator from public, anon, authenticated;
insert into workset_private.validator default values on conflict do nothing;

create or replace function public.workset_rehearse(since bigint, request jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  accepted public.workset_rehearsal_events;
  run_id text := coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'x-workset-rehearsal','default');
begin
  perform from public.prototype_workset__sync
    where (current_setting('role') = 'authenticated' and owner_id = auth.uid())
       or (current_setting('role') = 'anon' and key_digest = encode(sha256(convert_to(
          nullif(current_setting('request.headers',true)::jsonb->>'x-workset-key',''),'UTF8')), 'hex'))
    for update;
  if not found then raise insufficient_privilege; end if;

  if request is not null or run_id <> 'default' then
    if not exists (
      select from workset_private.validator
      where token::text = current_setting('request.headers',true)::jsonb->>'x-workset-validator'
    ) then raise insufficient_privilege; end if;
  end if;

  if request is not null then
    if jsonb_typeof(request->'changes') is distinct from 'array'
       or coalesce(request->>'id','') = '' then
      raise sqlstate 'PT400' using message = 'Invalid operation';
    end if;
    if jsonb_array_length(request->'changes') = 0 or
       jsonb_array_length(request->'changes') <> (
         select count(distinct item->>'key') from jsonb_array_elements(request->'changes') item
         where item ?& array['key','base','value']
       ) then
      raise sqlstate 'PT400' using message = 'Invalid changes';
    end if;
    select * into accepted from public.workset_rehearsal_events
      where scenario = run_id and operation_id = request->>'id';
    if found and accepted.operation <> request then
      raise sqlstate 'PT409' using message = 'Changed retry';
    end if;
    if not found then
      if exists (
        select from jsonb_array_elements(request->'changes') change
        where (change->>'base') is distinct from (
          select operation_id from public.workset_rehearsal_events
          where scenario = run_id and operation->'changes' @> jsonb_build_array(jsonb_build_object('key',change->>'key'))
          order by cursor_id desc limit 1
        )
      ) then
        raise sqlstate 'PT409' using message = 'Record changed';
      end if;
      if since is distinct from (select coalesce(max(cursor_id),0)
          from public.workset_rehearsal_events where scenario = run_id) then
        raise sqlstate 'PT409' using message = 'Journal changed';
      end if;
      if exists (
        select from jsonb_array_elements(request->'changes') item
        where item->>'key' like 'workout:%' and item->'value' <> 'null'::jsonb
          and item->>'key' is distinct from 'workout:' || nullif(
            case when item->'value' ? 'plan' then item#>>'{value,plan,id}'
              else item#>>'{value,id}' end, '')
      ) then
        raise sqlstate 'PT400' using message = 'Invalid workout identity';
      end if;
      if exists (
        select from jsonb_array_elements(request->'changes') item
        left join lateral (
          select prior->'value' as saved
          from public.workset_rehearsal_events e,
            jsonb_array_elements(e.operation->'changes') prior
          where e.scenario = run_id and e.operation_id = item->>'base'
            and prior->>'key' = item->>'key'
        ) parent on true
        cross join lateral (select coalesce((saved->>'number')::bigint,0) as previous) revision
        where item->>'key' like 'workout:%' and item->'value' ? 'plan'
          and ((saved ? 'plan' and saved->'plan' is distinct from item#>'{value,plan}')
            or item#>'{value,number}' is distinct from to_jsonb(previous + 1)
            or item#>'{value,operation,base}' is distinct from to_jsonb(previous)
            or item#>>'{value,operation,id}' is distinct from
              (item#>>'{value,plan,id}') || ':' || (previous + 1)::text)
      ) then
        raise sqlstate 'PT400' using message = 'Invalid workout revision';
      end if;
      insert into public.workset_rehearsal_events(scenario,cursor_id, operation)
        select run_id,coalesce(max(cursor_id),0)+1, request from public.workset_rehearsal_events where scenario = run_id
        returning * into accepted;
    end if;
  end if;

  return jsonb_build_object(
    'receipt',accepted.cursor_id,
    'head',(select coalesce(max(cursor_id),0) from public.workset_rehearsal_events where scenario = run_id),
    'events',(select coalesce(jsonb_agg(operation order by cursor_id),'[]')
      from (select cursor_id, operation from public.workset_rehearsal_events
        where scenario = run_id and cursor_id > since order by cursor_id limit 50) page));
end $$;
revoke all on function public.workset_rehearse(bigint,jsonb) from public;
grant execute on function public.workset_rehearse(bigint,jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
create table if not exists public.workset_recovery_rows (
  id text primary key,
  source text not null,
  position integer not null,
  record jsonb not null
);
alter table public.workset_recovery_rows enable row level security;
revoke all on public.workset_recovery_rows from public, anon, authenticated;

create or replace function public.workset_backfill()
returns void language plpgsql security invoker set search_path = '' as $$
begin
  lock table public.prototype_workset__workouts in share mode;
  insert into public.workset_recovery_rows(id,source,position,record)
    select id,source,position,record from public.prototype_workset__workouts
    on conflict (id) do nothing;
  if exists (
    select id,source,position,record from public.workset_recovery_rows
    except select id,source,position,record from public.prototype_workset__workouts
  ) then
    raise sqlstate 'PT409' using message = 'History differs from snapshot';
  end if;
end
$$;
revoke all on function public.workset_backfill() from public, anon, authenticated;

\if :{?workset_fixture}
do $$ begin perform public.workset_backfill(); end $$;
create table workset_private.snapshot as
  select revision, settings, seed_gzip_base64 as seed from public.prototype_workset__sync;
revoke all on workset_private.snapshot from public, anon, authenticated;

create function workset_private.recovery()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'snapshot', jsonb_build_object(
      'version', 3,
      'records', s.settings || jsonb_build_object('workouts', (
        select coalesce(jsonb_agg(record order by position, id),'[]')
        from public.workset_recovery_rows where source = 'local')),
      'archive', jsonb_build_object(
        'singleton', to_jsonb(s),
        'journal', '{}'::jsonb,
        'imported', (select coalesce(jsonb_agg(jsonb_build_object(
          'id',id,'position',position,'record',record) order by position, id),'[]')
          from public.workset_recovery_rows where source = 'imported'))),
    'feed', (select jsonb_build_object('cursor', coalesce(max(cursor_id),0),
      'events', coalesce(jsonb_agg(operation order by cursor_id),'[]'))
      from public.workset_rehearsal_events where scenario = 'default')
  ) from workset_private.snapshot s
$$;
revoke all on function workset_private.recovery() from public, anon, authenticated;
\endif
commit;
