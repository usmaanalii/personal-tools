begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
insert into public.prototype_hifdh_companion__sessions
  (user_id,id,edition,started_at,ended_at,active_ms,reads,hints)
values (auth.uid(),'20000000-0000-4000-8000-000000000001','qul-1405h',
  now()-interval '1 minute',now(),45000,'[]','{112:1:1}');
insert into public.prototype_hifdh_companion__thresholds values (auth.uid(),0,3), (auth.uid(),112,0);

select results_eq(
  $$update public.prototype_hifdh_companion__sessions set mistakes = hints returning active_ms$$,
  'values (45000::bigint)', 'Review updates keep active time');
select results_eq(
  $$update public.prototype_hifdh_companion__sessions set deleted_at = now() where deleted_at is null returning active_ms$$,
  'values (45000::bigint)', 'Owners can move an active session to Deleted');
select is_empty('select * from public.prototype_hifdh_companion__sessions where deleted_at is null','Deleted sessions leave the active record');
select throws_ok('delete from public.prototype_hifdh_companion__sessions','42501',null,'Clients cannot erase a session permanently');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is_empty('update public.prototype_hifdh_companion__sessions set deleted_at=null returning id','Cannot restore another account session');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select results_eq(
  $$update public.prototype_hifdh_companion__sessions set deleted_at = null where deleted_at is not null returning active_ms,hints,mistakes$$,
  $$values (45000::bigint,array['112:1:1'],array['112:1:1'])$$,'Restore retains the timer, hints and confirmed mistakes');
select throws_ok(
  $$update public.prototype_hifdh_companion__sessions set active_ms = 61000$$,
  '23514',null,'Active time cannot exceed elapsed time');
select throws_ok(
  $$update public.prototype_hifdh_companion__sessions set mistakes = array['112:1:2']$$,
  '23514',null,'Only retained review marks count');
select throws_ok(
  $$update public.prototype_hifdh_companion__thresholds set threshold = -1$$,
  '23514',null,'Negative thresholds are invalid');
select throws_ok(
  $$update public.prototype_hifdh_companion__sessions set user_id = '10000000-0000-4000-8000-000000000002'$$,
  '42501',null,'Cannot transfer history');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is_empty('select * from public.prototype_hifdh_companion__sessions','Other sessions are private');
select is_empty('select * from public.prototype_hifdh_companion__thresholds','Other rules are private');
select is_empty('update public.prototype_hifdh_companion__thresholds set threshold=5 returning surah','Cannot edit another account');
select throws_ok(
  $$insert into public.prototype_hifdh_companion__thresholds values ('10000000-0000-4000-8000-000000000001',1,3)$$,
  '42501',null,'Cannot forge another account rule');

insert into public.prototype_hifdh_companion__thresholds values (auth.uid(),112,1);
insert into public.prototype_hifdh_companion__sessions
  (user_id,id,edition,started_at,ended_at,active_ms,reads)
values (auth.uid(),'20000000-0000-4000-8000-000000000001','qul-1405h',now(),now(),0,'[]');

set local role anon;
select throws_ok('select * from public.prototype_hifdh_companion__sessions','42501',null,'No anonymous history');
select throws_ok('select * from public.prototype_hifdh_companion__thresholds','42501',null,'No anonymous settings');
reset role;
delete from auth.users where id='10000000-0000-4000-8000-000000000001';
select is_empty($$select 1 from public.prototype_hifdh_companion__sessions where user_id='10000000-0000-4000-8000-000000000001'$$,'Deleted history cascades');
select is_empty($$select 1 from public.prototype_hifdh_companion__thresholds where user_id='10000000-0000-4000-8000-000000000001'$$,'Deleted rules cascade');
select results_eq(
  $$select threshold from public.prototype_hifdh_companion__sessions join public.prototype_hifdh_companion__thresholds using(user_id) where user_id='10000000-0000-4000-8000-000000000002'$$,
  'values (1::smallint)', 'Other account keeps both records');
select * from finish();
rollback;
