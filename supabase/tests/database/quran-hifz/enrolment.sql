begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into public.quran_mushaf_pages (number, projection) values
  (291, '{"number":291,"lines":[
    {"number":1,"tokens":[{"kind":"word","reference":"17:88:1"}]},
    {"number":2,"tokens":[{"kind":"word","reference":"17:95:4"},{"kind":"end","verseNumber":95}]}
  ]}');

insert into auth.users (id) values
  ('22600000-0000-4000-8000-000000000001'),
  ('22600000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claim.sub = '22600000-0000-4000-8000-000000000001';

insert into public.prototype_hifz_pages
  (user_id, edition, page, first_aayah, last_aayah, start_date)
select auth.uid(), 'qul-1421h', 291, array[17,86], array[17,97], date '2026-12-25'
from generate_series(1,2)
on conflict do nothing;

select results_eq(
  $$ select edition, page, first_aayah, last_aayah, start_date from public.prototype_hifz_pages $$,
  $$ values ('qul-1421h', 291, array[17,86], array[17,97], date '2026-12-25') $$,
  'The owner sees one crossover passage after retrying'
);

select throws_ok(
  $$ insert into public.prototype_hifz_pages values
     (auth.uid(), 'qul-1421h', 291, array[17,97], array[17,86], current_date) $$,
  '23514', null, 'Reversed passages are rejected'
);

create function pg_temp.can_start(source text, sheet int, endpoint int[]) returns boolean
language plpgsql as $$
begin
  insert into public.prototype_hifz_pages values
    (auth.uid(), source, sheet, endpoint, endpoint, current_date);
  return true;
exception when check_violation then
  return false;
end;
$$;

select results_eq(
  $$ select aayah from generate_series(76, 83) aayah
     where pg_temp.can_start('qul-1405h', 121, array[5,aayah]) order by aayah $$,
  $$ select generate_series(77, 82) $$,
  'QUL 1405H page 121 accepts only 5:77 through 5:82'
);

select is_empty(
  $$ select edition, page, endpoint from (values
       ('unknown', 291, array[17,90]),
       ('qul-1421h', 605, array[17,90]),
       ('foundation-1441h', 291, array[17,112]),
       ('qul-1421h', 291, array[17,null])
     ) inputs(edition, page, endpoint)
     where pg_temp.can_start(edition, page, endpoint) $$,
  'Invalid editions, pages and aayahs cannot be saved'
);

select throws_ok(
  $$ insert into public.prototype_hifz_pages values
     (auth.uid(), 'qul-1421h', 1, array[2,282], array[2,282], current_date) $$,
  '23514', null, 'A valid passage entirely beyond the selected QUL page is rejected'
);

select results_eq(
  $$ select aayah from generate_series(87, 96) aayah
     where pg_temp.can_start('foundation-1441h', 291, array[17,aayah]) order by aayah $$,
  $$ select generate_series(88, 95) $$,
  'Foundation includes both published boundaries and excludes adjacent QUL-only aayahs'
);

select ok(
  not pg_temp.can_start('foundation-1441h', 2, array[2,1]),
  'An unpublished Foundation page cannot borrow the QUL boundaries'
);

set local request.jwt.claim.sub = '22600000-0000-4000-8000-000000000002';
select is_empty('select * from public.prototype_hifz_pages', 'Another learner cannot read the passage');

select throws_ok(
  $$ insert into public.prototype_hifz_pages values
     ('22600000-0000-4000-8000-000000000001', 'qul-1421h', 2, array[2,1], array[2,5], current_date) $$,
  '42501', null, 'Another learner cannot start a page for the owner'
);

set local role anon;
set local request.jwt.claim.sub = '';
select throws_ok('select * from public.prototype_hifz_pages', '42501', null, 'Visitors cannot read pages');

select throws_ok(
  $$ insert into public.prototype_hifz_pages values
     ('22600000-0000-4000-8000-000000000001', 'qul-1421h', 2, array[2,1], array[2,5], current_date) $$,
  '42501', null, 'Visitors cannot start pages'
);

select * from finish();
rollback;
