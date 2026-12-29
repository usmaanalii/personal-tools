begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id) values
  ('22900000-0000-4000-8000-000000000001'),
  ('22900000-0000-4000-8000-000000000002');

insert into public.prototype_hifz_pages
select id, 'qul-1405h', 292, array[17,96], array[17,103], date '2026-12-20'
from auth.users where id in (
  '22900000-0000-4000-8000-000000000001',
  '22900000-0000-4000-8000-000000000002'
);

set local role authenticated;
set local request.jwt.claim.sub = '22900000-0000-4000-8000-000000000001';

insert into public.prototype_hifz_completions
select *, date '2026-12-21', date '2026-12-21', 4 from public.prototype_hifz_pages;

insert into public.prototype_hifz__salah
select *, date '2026-12-21', date '2026-12-22', array[17,96], array[17,100]
from public.prototype_hifz_pages;

insert into public.prototype_hifz_completions
select *, date '2026-12-22', date '2026-12-22', 1 from public.prototype_hifz_pages;

select results_eq(
  $$ select s.recited_date, s.from_aayah, s.to_aayah, c.mistakes, c.recorded_at < s.recorded_at
     from public.prototype_hifz__salah s cross join public.prototype_hifz_completions c
     order by c.scheduled_date $$,
  $$ values (date '2026-12-22', array[17,96], array[17,100], 4, true),
            (date '2026-12-22', array[17,96], array[17,100], 1, false) $$,
  'The learner sees a passage across two pages between their original reviews'
);

select throws_ok(
  $$ insert into public.prototype_hifz__salah
     select *, date '2026-12-21', date '2026-12-21', array[17,95], array[17,99]
     from public.prototype_hifz_pages $$,
  '23514', null, 'A portion cannot begin before the assignment on the preceding page'
);

delete from public.prototype_hifz__salah where recited_date = '2026-12-22';

select is_empty(
  $$ select * from public.prototype_hifz__salah $$,
  'The learner can undo a salah entry'
);

select throws_ok(
  $$ insert into public.prototype_hifz__salah
     select *, date '2026-12-22', date '2026-12-21', array[17,96], array[17,100]
     from public.prototype_hifz_pages $$,
  '42501', null, 'Salah cannot precede the actual review'
);

insert into public.prototype_hifz__salah
select *, date '2026-12-21', date '2026-12-22', array[17,96], array[17,103]
from public.prototype_hifz_pages;

select throws_ok(
  $$ insert into public.prototype_hifz__salah
     select *, date '2026-12-22', date '2026-12-22', array[17,96], array[17,103]
     from public.prototype_hifz_pages $$,
  '23505', null, 'Two source readings cannot duplicate the same portion on the same day'
);

set local request.jwt.claim.sub = '22900000-0000-4000-8000-000000000002';

select is_empty(
  $$ select * from public.prototype_hifz__salah $$,
  'Another learner cannot read the passage'
);

delete from public.prototype_hifz__salah;
insert into public.prototype_hifz_completions
select *, date '2026-12-21', date '2026-12-21', 0 from public.prototype_hifz_pages;

insert into public.prototype_hifz__salah
select *, date '2026-12-21', date '2026-12-21', array[17,97], array[17,98]
from public.prototype_hifz_pages;

reset role;
delete from auth.users where id = '22900000-0000-4000-8000-000000000002';

select results_eq(
  $$ select user_id from public.prototype_hifz__salah
     where user_id in ('22900000-0000-4000-8000-000000000001', '22900000-0000-4000-8000-000000000002') $$,
  $$ values ('22900000-0000-4000-8000-000000000001'::uuid) $$,
  'Undo and account deletion leave the other learner’s entry intact'
);

set local role anon;

select throws_ok(
  $$ select * from public.prototype_hifz__salah $$,
  '42501', null, 'Guests cannot read private salah entries'
);

select * from finish();
rollback;
