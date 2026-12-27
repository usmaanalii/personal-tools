begin;
create extension if not exists pgtap with schema extensions;
\ir entries.inc
select plan(10);

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';

insert into public.prototype_reading_lab__entries values (1, auth.uid(), 'original');

select results_eq(
  'select note from public.prototype_reading_lab__entries',
  $$values ('original'::text)$$, 'A reads their own inserted note'
);

select results_eq(
  $$select note from public.prototype_reading_lab__save_entry(1, auth.uid(), 'revised')$$,
  $$values ('revised'::text)$$, 'A edits their own note through the RPC'
);

select throws_ok(
  $$update public.prototype_reading_lab__entries set user_id = '10000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'A cannot reassign the row'
);

select throws_ok(
  $$select * from public.prototype_reading_lab__save_entry(1, '10000000-0000-4000-8000-000000000002', 'transfer')$$,
  '42501', null, 'A cannot transfer the row through the RPC'
);

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';

select throws_ok(
  $$insert into public.prototype_reading_lab__entries values (2, '10000000-0000-4000-8000-000000000001', 'forged')$$,
  '42501', null, 'B cannot insert as A'
);

select is_empty('select * from public.prototype_reading_lab__entries', 'B cannot read the note');

select is_empty(
  $$update public.prototype_reading_lab__entries set note = 'edited' returning id$$,
  'B cannot edit the note'
);

select is_empty(
  $$select * from public.prototype_reading_lab__save_entry(1, auth.uid(), 'taken')$$,
  'B cannot obtain or change the note through the RPC'
);

set local role anon;
set local request.jwt.claim.sub = '';

select throws_ok('select * from public.prototype_reading_lab__entries', '42501', null, 'Anonymous reads are forbidden');

select throws_ok(
  $$select * from public.prototype_reading_lab__save_entry(1, null, 'anonymous')$$,
  '42501', null, 'Anonymous RPC execution is forbidden'
);

select * from finish();
rollback;
