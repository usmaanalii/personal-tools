begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users(id) values ('8819147a-f325-4dd3-aa4b-8c2085001f16');
insert into public.prototype_workset__staging(owner_id, validator_digest, site_digest)
values ('8819147a-f325-4dd3-aa4b-8c2085001f16', sha256('validator'), sha256('site'));

set local role authenticated;
set local request.jwt.claims = '{"sub":"8819147a-f325-4dd3-aa4b-8c2085001f16"}';
set local request.headers = '{"x-workset-validator":"validator"}';

select is(public.prototype_workset__stage(0),
  '{"receipt":null,"head":0,"events":[]}'::jsonb,
  'A provisioned owner opens an empty staging journal');

select is(public.prototype_workset__stage(0,
  '{"id":"first","changes":[{"key":"draft","base":null,"value":null}]}'),
  '{"receipt":1,"head":1,"events":[{"id":"first","changes":[{"key":"draft","base":null,"value":null}]}]}'::jsonb,
  'The first validated write returns its receipt and event');

set local role anon;
set local request.headers = '{"x-workset-validator":"validator","x-workset-key":"site"}';

select is(public.prototype_workset__stage(0),
  '{"receipt":null,"head":1,"events":[{"id":"first","changes":[{"key":"draft","base":null,"value":null}]}]}'::jsonb,
  'The validated Site reads the owner event');

select is(public.prototype_workset__stage(0,
  '{"id":"first","changes":[{"key":"draft","base":null,"value":null}]}')->>'receipt',
  '1', 'A Site retry returns the original owner receipt');

select throws_ok($$select public.prototype_workset__stage(1,
  '{"id":"first","changes":[{"key":"draft","base":"first","value":null}]}')$$,
  'PT409', null, 'Changed retries conflict');

select throws_ok($$select public.prototype_workset__stage(0,
  '{"id":"later","changes":[{"key":"draft","base":"first","value":null}]}')$$,
  'PT409', null, 'A stale journal cursor rejects a new operation');

select throws_ok($$select public.prototype_workset__stage(1,
  '{"id":"later","changes":[{"key":"draft","base":null,"value":null}]}')$$,
  'PT409', null, 'A current cursor cannot overwrite a newer draft revision');

select throws_ok($$select public.prototype_workset__stage(1,
  '{"id":"bad","changes":[{"key":"draft","base":"first","value":null},{"key":"draft","base":"first","value":null}]}')$$,
  'PT400', null, 'A batch cannot change a record twice');

select is(public.prototype_workset__stage(1,
  '{"id":"second","changes":[{"key":"draft","base":"first","value":null}]}'),
  '{"receipt":2,"head":2,"events":[{"id":"second","changes":[{"key":"draft","base":"first","value":null}]}]}'::jsonb,
  'The Site advances the draft and receives only the new event');

set local request.headers = '{"x-workset-validator":"validator"}';
select throws_ok('select public.prototype_workset__stage(0)', '42501', null,
  'The validator alone cannot read as the Site');

set local request.headers = '{"x-workset-key":"site"}';
select throws_ok('select public.prototype_workset__stage(0)', '42501', null,
  'A Site key without validation cannot read');
select throws_ok('select * from public.prototype_workset__events', '42501', null,
  'The Site cannot read the raw journal');

set local role authenticated;
set local request.headers = '{}';
select throws_ok('select public.prototype_workset__stage(0)', '42501', null,
  'The owner cannot bypass the validator');
select throws_ok('select * from public.prototype_workset__staging', '42501', null,
  'The owner cannot read the digests');

set local request.jwt.claims = '{"sub":"8819147a-f325-4dd3-aa4b-8c2085001f17"}';
set local request.headers = '{"x-workset-validator":"validator","x-workset-key":"site"}';
select throws_ok('select public.prototype_workset__stage(0)', '42501', null,
  'Another account cannot fall back to Site credentials');

reset role;
insert into auth.users(id) values ('8819147a-f325-4dd3-aa4b-8c2085001f17');
delete from auth.users where id = '8819147a-f325-4dd3-aa4b-8c2085001f17';
select is((select count(*) from public.prototype_workset__events), 2::bigint,
  'Deleting an unrelated user preserves the staging events');

delete from auth.users where id = '8819147a-f325-4dd3-aa4b-8c2085001f16';
select is_empty('select * from public.prototype_workset__events',
  'Deleting the staging owner removes the journal');
select is_empty('select * from public.prototype_workset__staging',
  'Deleting the staging owner removes staging credentials');

select * from finish();
rollback;
