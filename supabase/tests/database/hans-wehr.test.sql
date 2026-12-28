begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id) values ('10000000-0000-4000-8000-000000000001');
insert into public.quran_reader_hans_wehr (owner_id, id, word, definition, spelling, family)
values
  ('10000000-0000-4000-8000-000000000001', 1, 'كتب', 'write', 'كتب', 'كتب'),
  ('10000000-0000-4000-8000-000000000001', 2, 'كتاب', 'book', 'كتاب', 'كتب');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select is(public.quran_reader_hans_wehr_lookup('كتاب','كتب'),
  '[{"id":2,"word":"كتاب","definition":"book","match":"headword"},
    {"id":1,"word":"كتب","definition":"write","match":"root"}]'::jsonb,
  'owner sees headwords followed by the remaining root entries');

select is(public.quran_reader_hans_wehr_lookup('غريب',null), '[]'::jsonb,
  'an owner can distinguish a missing spelling from missing access');
select throws_ok('delete from public.quran_reader_hans_wehr', '42501', null,
  'the reader cannot change the dictionary');

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is(public.quran_reader_hans_wehr_lookup('كتاب','كتب'), null::jsonb,
  'another account has no dictionary');
select is_empty('select * from public.quran_reader_hans_wehr', 'direct reads also isolate accounts');

set local role anon;
select throws_ok($$select public.quran_reader_hans_wehr_lookup('كتاب','كتب')$$,
  '42501', null, 'guests cannot use the private lookup');

reset role;
insert into auth.users (id) values ('10000000-0000-4000-8000-000000000002');
insert into public.quran_reader_hans_wehr (owner_id, id, word, definition, spelling)
values ('10000000-0000-4000-8000-000000000002', 3, 'باب', 'door', 'باب');
delete from auth.users where id = '10000000-0000-4000-8000-000000000001';
select results_eq('select id from public.quran_reader_hans_wehr', 'values (3)',
  'account deletion removes only its own dictionary');

select * from finish();
rollback;
