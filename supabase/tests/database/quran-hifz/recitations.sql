begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id) values
  ('22800000-0000-4000-8000-000000000001'),
  ('22800000-0000-4000-8000-000000000002');

insert into public.prototype_hifz_pages
select id, 'qul-1421h', 2, array[2,1], array[2,5], date '2026-12-20'
from auth.users where id in (
  '22800000-0000-4000-8000-000000000001',
  '22800000-0000-4000-8000-000000000002'
);

set local role authenticated;
set local request.jwt.claim.sub = '22800000-0000-4000-8000-000000000002';
insert into public.prototype_hifz_completions
select *, date '2026-12-21', date '2026-12-21', 4 from public.prototype_hifz_pages;

set local request.jwt.claim.sub = '22800000-0000-4000-8000-000000000001';
insert into public.prototype_hifz_completions
select *, date '2026-12-21', date '2026-12-22', 2 from public.prototype_hifz_pages;

insert into public.prototype_hifz_completions
select *, date '2026-12-21', date '2026-12-23', 3 from public.prototype_hifz_pages
on conflict do nothing;

insert into public.prototype_hifz_completions
select *, date '2026-12-22', date '2026-12-22' from public.prototype_hifz_pages;

select results_eq(
  $$ select scheduled_date, completed_date, mistakes
     from public.prototype_hifz_completions order by scheduled_date $$,
  $$ values (date '2026-12-21', date '2026-12-22', 2),
            (date '2026-12-22', date '2026-12-22', null::integer) $$,
  'The learner sees only their original Monday and Tuesday completions after retrying Monday'
);

select throws_ok(
  $$ insert into public.prototype_hifz_completions
     select *, date '2026-12-23', date '2026-12-23', -1 from public.prototype_hifz_pages $$,
  '23514', null, 'A negative mistake count is rejected'
);

select throws_ok(
  $$ insert into public.prototype_hifz_completions
     select *, date '2026-12-23', date '2026-12-22', 1 from public.prototype_hifz_pages $$,
  '23514', null, 'The completion date cannot precede the scheduled reading'
);

select throws_ok(
  $$ insert into public.prototype_hifz_completions values
     ('22800000-0000-4000-8000-000000000002', 'qul-1421h', 2, array[2,1], array[2,5],
      date '2026-12-20', date '2026-12-22', date '2026-12-22', 0) $$,
  '42501', null, 'A learner cannot complete a reading for another account'
);

insert into public.prototype_hifz_completions
select *, date '2026-12-23', date '2026-12-23', 2,
  '[{"ref":"2:2:1","kind":"Peek","history":"Red"},{"ref":"2:2:3","kind":"Mistake"}]'::jsonb
from public.prototype_hifz_pages;

update public.prototype_hifz_completions set repetitions = 1 where scheduled_date = '2026-12-23';

select results_eq(
  $$ select mistakes, marks->0->>'history', repetitions
     from public.prototype_hifz_completions order by scheduled_date $$,
  $$ values (2, null::text, 0), (null, null, 0), (2, 'Red', 1) $$,
  'The learner retains raw counts, highlights and practice on their own readings'
);

select throws_ok(
  $$ update public.prototype_hifz_completions set recorded_at = now() $$,
  '42501', null, 'Logging repetitions does not grant permission to change the original save time'
);

set local request.jwt.claim.sub = '22800000-0000-4000-8000-000000000002';
update public.prototype_hifz_completions set repetitions = 2;

set local request.jwt.claim.sub = '22800000-0000-4000-8000-000000000001';
select is(
  (select repetitions from public.prototype_hifz_completions where scheduled_date = '2026-12-23'),
  1, 'Logging repetitions in another account leaves this learner’s practice unchanged'
);

insert into public.prototype_hifz_completions
select *, date '2026-12-24', date '2026-12-24', 0 from public.prototype_hifz_pages;

select results_eq(
  $$ select mistakes from public.prototype_hifz_completions
     where scheduled_date in ('2026-12-22', '2026-12-24') order by scheduled_date $$,
  $$ values (null::integer), (0) $$,
  'Omitting the count keeps it unknown while an explicit zero stays zero'
);

select * from finish();
rollback;
