begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- Provision only this transaction. The app roles cannot create or rotate keys.
insert into public.prototype_workset__sync (key_digest)
values (encode(sha256(convert_to('workset-test-only','UTF8')), 'hex'));
insert into public.prototype_workset__workouts (id, source, record)
values ('old', 'imported',
  '{"id":"old","source":"imported","date":"2025-05-02","title":"Pull","exercises":[]}');

insert into auth.users(id) values ('8819147a-f325-4dd3-aa4b-8c2085001f16');
update public.prototype_workset__sync
  set owner_id = '8819147a-f325-4dd3-aa4b-8c2085001f16', seed_gzip_base64 = 'test-export';
set local role authenticated;
set local request.jwt.claims = '{"sub":"8819147a-f325-4dd3-aa4b-8c2085001f17"}';
set local request.headers = '{"x-workset-key":"workset-test-only"}';
select is(public.prototype_workset__read(), null::jsonb,
  'An unrelated account cannot read the archive even with the Site header');
select throws_ok($$select public.prototype_workset__save(0,
  '{"workouts":[],"gyms":[],"machines":[],"planState":{}}')$$, 'PT409', null,
  'An unrelated account cannot save');
select is_empty('select id from public.prototype_workset__workouts',
  'An unrelated account cannot read workouts');
select is_empty('select seed_gzip_base64 from public.prototype_workset__sync',
  'An unrelated account cannot read the original export');
select throws_ok($$update public.prototype_workset__sync set owner_id = auth.uid()$$,
  '42501', null, 'A signed-in user cannot claim the archive');
set local request.jwt.claims = '{}';

set local role anon;
set local request.headers = '{}';
select is(public.prototype_workset__read(), null::jsonb,
  'The publishable key alone cannot read settings');
select is_empty('select * from public.prototype_workset__workouts',
  'The publishable key alone cannot read the imported history');
select throws_ok(
  $$select public.prototype_workset__save(0, '{"workouts":[],"gyms":[],"machines":[],"planState":{}}')$$,
  'PT409', 'Workset revision changed', 'A missing deployment key cannot update the revision'
);
select throws_ok(
  $$insert into public.prototype_workset__workouts (id, source, record)
    values ('new','local','{"id":"new","source":"local","date":"2025-06-02","title":"Pull","exercises":[]}')$$,
  '42501', null, 'Anonymous callers cannot create workouts'
);
set local request.headers = '{"x-workset-key":"wrong"}';
select is(public.prototype_workset__read(), null::jsonb,
  'An incorrect key cannot read settings');

set local request.headers = '{"x-workset-key":"workset-test-only"}';
select throws_ok('select key_digest from public.prototype_workset__sync', '42501', null,
  'The Site cannot read the deployment key digest');
select throws_ok($$update public.prototype_workset__sync set key_digest = repeat('a',64)$$,
  '42501', null, 'The Site cannot change the key digest');
select is(public.prototype_workset__read(), '{"revision":0,"data":null}'::jsonb,
  'A new deployment begins with no device archive');
select throws_ok($$select public.prototype_workset__save(0, '{}')$$,
  '22023', 'Invalid Workset archive', 'An incomplete archive cannot erase the current one');
select throws_ok(
  $$select public.prototype_workset__save(0, '{
    "gyms":[],"machines":[],"planState":{},
    "workouts":[{"id":"bad","source":null,"date":"2025-06-02","title":"Test","exercises":[]}]
  }')$$,
  '23514', null, 'An explicit JSON null cannot bypass the source check'
);
select throws_ok(
  $$insert into public.prototype_workset__workouts (id, source, record)
    values ('bad','local','{"id":null,"source":"local","date":"2025-06-02","title":"Test","exercises":[]}')$$,
  '23514', null, 'An explicit JSON null cannot bypass the ID check'
);
select throws_ok(
  $$select public.prototype_workset__save(0, '{
    "gyms":[],"machines":[],"planState":{},
    "workouts":[{"id":"old","source":"local","date":"2025-06-02","title":"Test","exercises":[]}]
  }')$$,
  '42501', null, 'A local workout cannot overwrite an imported ID during upsert'
);
select is(public.prototype_workset__read(), '{"revision":0,"data":null}'::jsonb,
  'Rejected workouts also roll back changes to the settings and revision');
select is(
  public.prototype_workset__save(0, '{
    "gyms":[{"id":"gym"}], "machines":[], "planState":{"blocks":[]},
    "workouts":[
      {"id":"z","source":"local","date":"2025-06-02","title":"Test","purpose":"1rm","gymId":"gym",
       "exercises":[{"sets":[{"weight":50,"drops":[{"weight":30}]}]}]},
      {"id":"a","source":"local","date":"2025-06-01","title":"Legs","exercises":[]}
    ]
  }'),
  '{"revision":1}'::jsonb, 'An authorised initial save advances the revision'
);
select results_eq(
  $$select workout_date, title, purpose, gym_id, exercise_count from public.prototype_workset__workouts where id = 'z'$$,
  $$values ('2025-06-02'::text, 'Test'::text, '1rm'::text, 'gym'::text, 1)$$,
  'Workout fields are available to queries'
);
select is(
  public.prototype_workset__read() #> '{data,workouts,0,exercises,0,sets,0,drops,0,weight}',
  '30'::jsonb, 'A read preserves workout order and nested drops'
);
select is(
  public.prototype_workset__save(1, '{
    "gyms":[], "machines":[], "planState":{"blocks":[]},
    "workouts":[{"id":"z","source":"local","date":"2025-06-02","title":"Revised","exercises":[]}]
  }'),
  '{"revision":2}'::jsonb, 'An authorised update saves a new snapshot'
);
select throws_ok(
  $$select public.prototype_workset__save(1, '{"workouts":[],"gyms":[],"machines":[],"planState":{}}')$$,
  'PT409', 'Workset revision changed', 'A stale device cannot overwrite a newer save'
);
select is(
  public.prototype_workset__read(),
  '{"revision":2,"data":{"gyms":[],"machines":[],"planState":{"blocks":[]},
    "workouts":[{"id":"z","source":"local","date":"2025-06-02","title":"Revised","exercises":[]}]}}'::jsonb,
  'The update keeps edited rows, removes omitted local rows and preserves settings after a conflict'
);
select is_empty(
  $$update public.prototype_workset__workouts set position = 1 where source = 'imported' returning id$$,
  'The Site cannot update the original imported records'
);
select is_empty(
  $$delete from public.prototype_workset__workouts where source = 'imported' returning id$$,
  'The Site cannot delete the original imported records'
);
select results_eq(
  $$select id from public.prototype_workset__workouts order by id$$,
  $$values ('old'::text), ('z'::text)$$,
  'Imported and saved records coexist'
);
set local request.headers = '{}';
select is_empty('delete from public.prototype_workset__workouts returning id',
  'The publishable key alone cannot delete a saved workout');
select is_empty('select id from public.prototype_workset__workouts',
  'Saved records are hidden without the deployment key');

set local role authenticated;
set local request.jwt.claims = '{"sub":"8819147a-f325-4dd3-aa4b-8c2085001f16"}';
select is((select seed_gzip_base64 from public.prototype_workset__sync), 'test-export',
  'The owner can download the original export');
select throws_ok('select key_digest from public.prototype_workset__sync', '42501', null,
  'The owner cannot read the Site credential digest');
select throws_ok($$update public.prototype_workset__sync set seed_gzip_base64 = null$$,
  '42501', null, 'The owner cannot replace the original export');
select is_empty(
  $$delete from public.prototype_workset__workouts where source = 'imported' returning id$$,
  'The owner cannot remove imported rows');
select is(public.prototype_workset__read() #>> '{data,workouts,0,id}', 'z',
  'The owner can read the Site workout');
select is(public.prototype_workset__save(2, '{
  "gyms":[],"machines":[],"planState":{},
  "workouts":[{"id":"phone","source":"local","date":"2026-01-01","title":"Push","exercises":[]}]
}'), '{"revision":3}'::jsonb, 'The owner can save from the preview');
set local role anon;
set local request.headers = '{"x-workset-key":"workset-test-only"}';
select is(public.prototype_workset__read() #>> '{data,workouts,0,id}', 'phone',
  'The Site can read the signed-in save');

select * from finish();
rollback;
