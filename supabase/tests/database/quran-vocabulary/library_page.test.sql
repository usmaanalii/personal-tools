begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id) values
  ('19900000-0000-4000-8000-000000000001'),
  ('19900000-0000-4000-8000-000000000002');

insert into public.prototype_quran_vocabulary__known_words (
  user_id, identity_key, identity_version, occurrence, removal_id
) values
  ('19900000-0000-4000-8000-000000000001', 'ا', 1, '1:1:1', null),
  ('19900000-0000-4000-8000-000000000001', 'أ', 1, '1:1:2', null),
  ('19900000-0000-4000-8000-000000000001', 'ب', 1, '1:1:3', gen_random_uuid()),
  ('19900000-0000-4000-8000-000000000002', 'ت', 1, '1:1:4', null);

set local role authenticated;
set local request.jwt.claims = '{"sub":"19900000-0000-4000-8000-000000000001","is_anonymous":false}';

select results_eq(
  $$ select page->'rows'->0->>'identity_key', page->'rows'->1->>'identity_key', (page->>'total_learned')::int
     from public.prototype_quran_vocabulary__library_page(1, null) as page $$,
  $$ values ('أ'::text, 'ا'::text, 2) $$,
  'The library fetches a page and lookahead in ordinal order and counts only the owner’s active words'
);

select results_eq(
  $$ select page->'rows'->0->>'identity_key', jsonb_array_length(page->'rows'), (page->>'total_learned')::int
     from public.prototype_quran_vocabulary__library_page(1, 'أ') as page $$,
  $$ values ('ا'::text, 1, 2) $$,
  'Continuation resumes after the ordinal key and the total still covers the whole library'
);

set local request.jwt.claims = '{"sub":"19900000-0000-4000-8000-000000000001","is_anonymous":true}';

select is(
  public.prototype_quran_vocabulary__library_page(1, null),
  '{"rows":[],"total_learned":0}'::jsonb,
  'An anonymous account receives no data even with the authenticated database role'
);

reset role;
set local role anon;

select throws_ok(
  $$ select public.prototype_quran_vocabulary__library_page(1, null) $$,
  '42501', null, 'The anonymous database role cannot execute the library RPC'
);

reset role;
set local role service_role;

select throws_ok(
  $$ select public.prototype_quran_vocabulary__library_page(1, null) $$,
  '42501', null, 'The service role has no library RPC grant'
);

select * from finish();
rollback;
