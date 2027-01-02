begin;
\if :{?restore}
\if :{?local_owner}
\else
\set local_owner '11111111-1111-4111-8111-111111111111'
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111');
\endif
select jsonb_build_object('sub', :'local_owner'::uuid) as owner_claims \gset
insert into public.prototype_workset__sync(owner_id, key_digest, revision, settings, seed_gzip_base64)
  select :'local_owner'::uuid,
    encode(sha256(convert_to('synthetic-site','UTF8')), 'hex'),
    (s->>'revision')::bigint, s->'settings', s->>'seed'
  from (select :'restore'::jsonb->'singleton' as s) recovery;
insert into public.prototype_workset__workouts(id, source, position, record)
  select item->>'id', 'local', idx::integer, item
  from jsonb_array_elements(:'restore'::jsonb->'workouts') with ordinality as rows(item, idx)
  union all
  select item->>'id', 'imported', (item->>'position')::integer, item->'record'
  from jsonb_array_elements(:'restore'::jsonb->'imported') item;

create function pg_temp.replay(saved jsonb, feed jsonb default null) returns void language plpgsql security invoker as $$
declare
  events jsonb := coalesce(feed->'events', saved);
  event jsonb;
  previous bigint := 0;
begin
  if feed is not null and (
    jsonb_typeof(feed->'events') is distinct from 'array'
    or feed->'cursor' is distinct from to_jsonb(jsonb_array_length(events))
    or exists (select from jsonb_array_elements(saved) with ordinality as s(item, idx)
      where item is distinct from events->(idx::int - 1))
  ) then
    raise exception 'Journal history differs from snapshot';
  end if;
  for event in select value from jsonb_array_elements(events) loop
    if (public.workset_rehearse(previous, event)->>'receipt')::bigint is distinct from previous + 1 then
      raise exception 'Unexpected receipt during recovery';
    end if;
    previous := previous + 1;
  end loop;
end $$;
create function pg_temp.read_restored() returns jsonb language sql security invoker as $$
  select jsonb_build_object(
    'archive', public.prototype_workset__read(),
    'imported', (select jsonb_agg(jsonb_build_object('id',id,'position',position,'record',record)
      order by position, id) from public.prototype_workset__workouts where source = 'imported'),
    'journal', public.workset_rehearse(0))
$$;
select jsonb_build_object('x-workset-validator',token) as replay_headers
  from workset_private.validator \gset
set local role authenticated;
set local request.jwt.claims = :'owner_claims';
set local request.headers = :'replay_headers';
\if :{?later_feed}
select pg_temp.replay(:'restore'::jsonb->'events', :'later_feed'::jsonb) as replayed \gset
\else
select pg_temp.replay(:'restore'::jsonb->'events') as replayed \gset
\endif
commit;
begin;
\endif
create function pg_temp.check_retired_writes() returns void language plpgsql security invoker as $$
begin
  begin
    perform public.prototype_workset__save(1,
      '{"gyms":[],"machines":[],"planState":{},"workouts":[]}');
    raise exception 'Legacy snapshot replacement succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.prototype_workset__workouts where source = 'local';
    raise exception 'Direct delete permitted';
  exception when insufficient_privilege then null;
  end;
  assert not has_any_column_privilege(current_user,'public.prototype_workset__workouts','UPDATE, INSERT');
  assert not has_any_column_privilege(current_user,'public.prototype_workset__sync','UPDATE');
  assert not has_schema_privilege(current_user,'workset_private','USAGE');
end $$;
create function pg_temp.check_denied() returns void language plpgsql security invoker as $$
begin
  perform public.workset_rehearse(0);
  raise exception 'Unexpected journal access';
exception when insufficient_privilege then null;
end $$;
select jsonb_build_object('x-workset-validator',token) as auth_headers,
  jsonb_build_object('x-workset-validator',token,'x-workset-key','synthetic-site') as site_headers
  from workset_private.validator \gset
set local role authenticated;
set local request.headers = '{}';
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222"}';
do $$ begin perform pg_temp.check_denied(); end $$;
\if :{?restore}
set local request.jwt.claims = :'owner_claims';
\else
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111"}';
\endif
do $$ begin perform pg_temp.check_retired_writes(); end $$;
\if :{?restore}
select pg_temp.read_restored() || jsonb_build_object('seed', seed_gzip_base64) as owner_read
  from public.prototype_workset__sync \gset
\else
set local request.headers = :'auth_headers';
select public.workset_rehearse(0, :'finish') as saved \gset
\endif
commit;
begin;
set local role anon;
set local request.jwt.claims = '{}';
set local request.headers = '{}';
do $$ begin perform pg_temp.check_denied(); end $$;
set local request.headers = '{"x-workset-key":"synthetic-site"}';
do $$ begin perform pg_temp.check_retired_writes(); end $$;
\if :{?restore}
do $$ begin
  assert not has_column_privilege(current_user, 'public.prototype_workset__sync', 'seed_gzip_base64', 'SELECT');
end $$;
select pg_temp.read_restored() as site_read \gset
\endif
set local request.headers = :'site_headers';
select public.workset_rehearse(0, :'finish') as retried \gset
commit;
reset role;
\if :{?restore}
select jsonb_build_object('owner', :'owner_read'::jsonb, 'site', :'site_read'::jsonb,
  'retried', :'retried'::jsonb);
\else
select workset_private.recovery() || jsonb_build_object(
  'saved', :'saved'::jsonb, 'retried', :'retried'::jsonb);
\endif
