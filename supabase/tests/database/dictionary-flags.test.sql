begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
insert into public.quran_reader_dictionary_flags
  (dictionary, position, arabic, lookups, articles, status, note)
select source, '1:1:1', 'اسم', '[{"root":"سمو"}]', '[]', 'missing', 'Check'
from unnest(array['hans-wehr','lane','mufradat']) source;

update public.quran_reader_dictionary_flags set resolved = true where dictionary = 'lane';
select results_eq(
  'select dictionary, resolved from public.quran_reader_dictionary_flags order by dictionary',
  $$values ('hans-wehr', false), ('lane', true), ('mufradat', false)$$,
  'resolving one dictionary leaves the other two flags open at the same word');

select throws_ok(
  $$insert into public.quran_reader_dictionary_flags select * from public.quran_reader_dictionary_flags$$,
  '23505', null, 'the same account cannot duplicate a flag');
select throws_ok(
  $$update public.quran_reader_dictionary_flags set owner_id = '10000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'the owner cannot transfer flags into another account');

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is_empty('select * from public.quran_reader_dictionary_flags', 'other users cannot read the notes');
select is_empty('update public.quran_reader_dictionary_flags set resolved = true returning position',
  'other users cannot resolve the flags');
select is_empty('delete from public.quran_reader_dictionary_flags returning position',
  'other users cannot remove the flags');
select throws_ok(
  $$insert into public.quran_reader_dictionary_flags
    (owner_id, dictionary, position, arabic, lookups, articles, status, note)
    values ('10000000-0000-4000-8000-000000000001', 'lane', '1:1:2', 'الله', '[]', '[]', 'missing', '')$$,
  '42501', null, 'other users cannot add flags to the account');

insert into public.quran_reader_dictionary_flags
  (dictionary, position, arabic, lookups, articles, status, note)
values ('lane', '1:1:1', 'اسم', '[]', '[]', 'missing', 'Second reader');

set local role anon;
select throws_ok('select * from public.quran_reader_dictionary_flags', '42501', null,
  'signed-out users cannot read flags');

reset role;
delete from auth.users where id = '10000000-0000-4000-8000-000000000001';
select results_eq(
  $$select note from public.quran_reader_dictionary_flags
    where owner_id in ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002')$$,
  $$values ('Second reader')$$,
  'account deletion removes only the deleted reader’s flags');

select * from finish();
rollback;
