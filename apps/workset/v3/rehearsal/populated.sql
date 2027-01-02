begin;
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
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111"}';
set local request.headers = :'auth_headers';
do $$ begin perform pg_temp.check_retired_writes(); end $$;
select public.workset_rehearse(0, :'finish') as saved \gset
commit;
begin;
set local role anon;
set local request.jwt.claims = '{}';
set local request.headers = '{}';
do $$ begin perform pg_temp.check_denied(); end $$;
set local request.headers = :'site_headers';
do $$ begin perform pg_temp.check_retired_writes(); end $$;
select public.workset_rehearse(0, :'finish') as retried \gset
commit;
reset role;
select workset_private.recovery() || jsonb_build_object(
  'saved', :'saved'::jsonb, 'retried', :'retried'::jsonb);
