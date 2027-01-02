begin;
insert into public.prototype_workset__sync(key_digest)
values (encode(sha256(convert_to('synthetic-site','UTF8')), 'hex'));
set local role anon;
set local request.headers = '{"x-workset-key":"synthetic-site"}';

do $$
declare
  a jsonb := '{"id":"first","changes":[{"key":"workout:A","base":null,"value":{"reps":8}}]}';
  b jsonb := '{"id":"second","changes":[{"key":"workout:B","base":null,"value":{"reps":7}}]}';
begin
  assert public.workset_rehearse(0,a)->>'receipt' = '1';
  assert public.workset_rehearse(1,b)->>'receipt' = '2';
  assert public.workset_rehearse(0,a) = jsonb_build_object(
    'receipt',1,'head',2,'events',jsonb_build_array(a,b));
end $$;
do $$
begin
  perform public.workset_rehearse(2,'{"id":"first","changes":[{"key":"workout:A","base":null,"value":{"reps":9}}]}');
  raise exception 'Changed retry succeeded';
exception when sqlstate 'PT409' then null;
end $$;
do $$
begin
  assert public.workset_rehearse(2,'{"id":"delete","changes":[{"key":"workout:B","base":"second","value":null}]}')->>'receipt' = '3';
  perform public.workset_rehearse(3,'{"id":"stale","changes":[{"key":"workout:B","base":"second","value":{"reps":9}}]}');
  raise exception 'Stale correction replaced deletion';
exception when sqlstate 'PT409' then
  assert sqlerrm = 'Record changed';
end $$;
do $$
begin
  assert not has_function_privilege('anon','public.prototype_workset__save(bigint,jsonb)','execute');
  assert not has_table_privilege('authenticated','public.prototype_workset__workouts','DELETE');
  assert not has_column_privilege('anon','public.prototype_workset__sync','settings','UPDATE');
  assert not has_table_privilege('anon','public.workset_rehearsal_events','INSERT');
end $$;
set local request.headers = '{"x-workset-key":"synthetic-site","x-workset-rehearsal":"pages"}';
do $$
declare
  first_page jsonb;
  last_page jsonb;
begin
  for i in 1..51 loop
    perform public.workset_rehearse(i-1,jsonb_build_object(
      'id',i::text,'changes',jsonb_build_array(jsonb_build_object(
        'key','workout:' || i,'base',null,'value',null))));
  end loop;
  first_page := public.workset_rehearse(0);
  assert jsonb_array_length(first_page->'events') = 50;
  assert first_page->>'head' = '51';
  assert first_page->'events'->49->>'id' = '50';
  last_page := public.workset_rehearse(50);
  assert last_page->>'head' = '51';
  assert jsonb_array_length(last_page->'events') = 1;
  assert last_page->'events'->0->>'id' = '51';
end $$;
set local request.headers = '{"x-workset-key":"synthetic-site"}';
reset role;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111');
update public.prototype_workset__sync set owner_id = '11111111-1111-4111-8111-111111111111';
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222"}';
do $$
begin
  perform public.workset_rehearse(0);
  raise exception 'An unrelated account could read the journal';
exception when insufficient_privilege then null;
end $$;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111"}';
do $$
begin
  assert public.workset_rehearse(1)->'events'->0->>'id' = 'second';
  perform public.workset_rehearse(2,'{"id":"bad","changes":[]}');
  raise exception 'Empty operation accepted';
exception when sqlstate 'PT400' then null;
end $$;
reset role;
delete from auth.users where id='11111111-1111-4111-8111-111111111111';
set local role authenticated;
do $$
begin
  perform public.workset_rehearse(0);
  raise exception 'Unlinked owner retained access';
exception when insufficient_privilege then null;
end $$;
set local role anon;
do $$
begin
  assert jsonb_array_length(public.workset_rehearse(0)->'events') = 2;
end $$;
set local request.headers = '{}';
do $$
begin
  perform public.workset_rehearse(0);
  raise exception 'Keyless access';
exception when insufficient_privilege then null;
end $$;
reset role;
insert into public.prototype_workset__workouts (id,source,position,record) values
  ('local:1','local',1,'{"id":"local:1","source":"local","date":"2026-01-02","title":"Test","exercises":[],"note":"first"}'),
  ('gym-hero:01','imported',2,'{"id":"gym-hero:01","source":"imported","date":"2025-01-01","title":"Pull","exercises":[]}');
do $$
begin
  perform public.workset_backfill();
  perform public.workset_backfill();
  assert (select count(*) from public.workset_recovery_rows) = 2;
  assert not exists (
    (select id,source,position,record from public.prototype_workset__workouts)
    except (select id,source,position,record from public.workset_recovery_rows)
  );
end $$;
update public.prototype_workset__workouts set record = record || '{"note":"changed"}' where id='local:1';
do $$
begin
  perform public.workset_backfill();
  raise exception 'Mismatched history was silently ignored';
exception when sqlstate 'PT409' then
  assert (select record->>'note' from public.workset_recovery_rows where id='local:1') = 'first';
end $$;
rollback;
