begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into quran_vocabulary_private.library_catalogue (revision) values (repeat('a', 64));

insert into auth.users (id) values
  ('20100000-0000-4000-8000-000000000001'),
  ('20100000-0000-4000-8000-000000000002');

insert into public.prototype_quran_vocabulary__known_words (
  user_id, identity_key, identity_version, occurrence, learned_at, removal_id
) values
  ('20100000-0000-4000-8000-000000000001', 'أ', 1, '1:1:1', '2026-12-01 00:00:00Z', null),
  ('20100000-0000-4000-8000-000000000001', 'بَ', 1, '2:2:1', '2026-12-20 00:00:00Z', null),
  ('20100000-0000-4000-8000-000000000001', 'ت', 1, '2:2:2', '2026-12-20 00:00:00Z', null),
  ('20100000-0000-4000-8000-000000000001', 'ث', 1, '3:1:1', '2026-12-21 00:00:00Z', gen_random_uuid()),
  ('20100000-0000-4000-8000-000000000002', 'ج', 1, '4:1:1', '2026-12-22 00:00:00Z', null),
  ('20100000-0000-4000-8000-000000000002', 'ٱ', 1, '4:1:2', '2026-12-20 00:00:00Z', null);

set local role authenticated;
set local request.jwt.claims = '{"sub":"20100000-0000-4000-8000-000000000001","is_anonymous":false}';

select is(
  public.prototype_quran_vocabulary__library_search('{"matching":"qul"}'),
  '{"catalogue_unavailable":true}'::jsonb,
  'QUL search reports an unavailable catalogue before QUL annotations are published'
);

select results_eq(
  $$ select page->'rows'->0->>'identity_key', page->'rows'->1->>'identity_key',
      jsonb_array_length(page->'rows'), (page->>'total_learned')::int, page->'chapters'
    from public.prototype_quran_vocabulary__library_search('{"limit":1,"sort":"recent"}') as page $$,
  $$ values ('بَ'::text, 'ت'::text, 2, 3, '[1,2]'::jsonb) $$,
  'Recent search returns a bounded page and lookahead with the owner’s global total and chapters'
);

select results_eq(
  $$ select page->'rows'->0->>'identity_key', page->'rows'->1->>'identity_key'
    from public.prototype_quran_vocabulary__library_search('{"limit":1,"sort":"recent","after":"بَ"}') as page $$,
  $$ values ('ت'::text, 'أ'::text) $$,
  'Recent continuation advances through the timestamp tie before the older word'
);

select results_eq(
  $$ select page->'rows'->0->>'identity_key', page->'rows'->1->>'identity_key'
    from public.prototype_quran_vocabulary__library_search('{"limit":1,"sort":"oldest","after":"أ"}') as page $$,
  $$ values ('بَ'::text, 'ت'::text) $$,
  'Oldest continuation returns the newer words in ordinal tie order'
);

select results_eq(
  $$ select page->'rows'->0->>'occurrence', jsonb_array_length(page->'rows'),
      (page->>'total_learned')::int, page->'chapters'
    from public.prototype_quran_vocabulary__library_search('{"limit":1,"sort":"recent","chapter":1}') as page $$,
  $$ values ('1:1:1'::text, 1, 3, '[1,2]'::jsonb) $$,
  'Chapter filtering finds older words beyond the first recent page and preserves global facets'
);

select results_eq(
  $$ select page->'rows'->0->>'identity_key', jsonb_array_length(page->'rows')
    from public.prototype_quran_vocabulary__library_search('{"q":"بُ"}') as page $$,
  $$ values ('بَ'::text, 1) $$,
  'Arabic search matches the stored word when both spellings have different vowel marks'
);

reset role;

insert into quran_vocabulary_private.library_occurrences (occurrence, meaning)
values ('1:1:1', 'The Most Merciful'), ('2:2:1', 'The Book');

set local role authenticated;

select results_eq(
  $$ select page->'rows'->0->>'meaning', jsonb_array_length(page->'rows')
    from public.prototype_quran_vocabulary__library_search('{"limit":1,"q":" mErCiFuL "}') as page $$,
  $$ values ('The Most Merciful'::text, 1) $$,
  'English search returns the original contextual meaning from beyond the first recent page'
);

reset role;

update quran_vocabulary_private.library_occurrences
set annotations_available = true, roots = array['كتب', 'قول'], grammar = array['noun', 'verb']
where occurrence = '2:2:1';

update quran_vocabulary_private.library_occurrences
set annotations_available = true
where occurrence = '1:1:1';

set local role authenticated;

select results_eq(
  $$ select page->'rows'->0->>'identity_key', page->'rows'->1->>'identity_key',
      jsonb_array_length(page->'rows'), (page->>'has_unavailable_annotations')::boolean
    from public.prototype_quran_vocabulary__library_search('{"root":"قَوْل","grammar":"verb"}') as page $$,
  $$ values ('بَ'::text, 'ت'::text, 2, true) $$,
  'Combined linguistic filters return secondary-root matches and retain temporarily unannotated words'
);

reset role;

insert into public.prototype_quran_vocabulary__known_words (user_id, identity_key, identity_version, occurrence, learned_at)
values ('20100000-0000-4000-8000-000000000001', 'ح', 1, '2:2:3', '2026-12-19 00:00:00Z');

insert into quran_vocabulary_private.library_occurrences (occurrence, annotations_available, roots)
values ('2:2:3', true, array['قول']);

update quran_vocabulary_private.library_catalogue set qul_revision = repeat('b', 64);

insert into quran_vocabulary_private.library_qul_annotations (occurrence, roots, grammar)
values ('1:1:1', array['قول'], array['noun']), ('2:2:1', array['حكم'], array['verb']),
  ('2:2:2', array['قول'], array['verb']);

insert into quran_vocabulary_private.library_occurrences (occurrence, meaning)
values ('2:2:2', 'the saying');

set local role authenticated;

select results_eq(
  $$ select page->'rows'->0->>'identity_key', page->'rows'->0->>'meaning',
      page->'rows'->0->'group'->>'key', jsonb_array_length(page->'rows'),
      (page->>'total_learned')::int, (page->>'has_unavailable_annotations')::boolean
    from public.prototype_quran_vocabulary__library_search(
      '{"matching":"qul","root":"قَوْل","grammar":"verb","group":"root","q":"the"}'
    ) as page $$,
  $$ values ('ت'::text, 'the saying'::text, 'root:قول'::text, 1, 4, false) $$,
  'QUL root and grammar filters return the QUL root group with the shared English meaning'
);

select results_eq(
  $$ select page->'rows'->0->'group', page->'rows'->1->'group', page->'rows'->2->'group', page->'rows'->3->'group'
    from public.prototype_quran_vocabulary__library_search('{"limit":3,"group":"root","after":"بَ","afterGroup":"root:قول"}') as page $$,
  $$ values (
    '{"kind":"root","key":"root:قول","label":"قول","total":2}'::jsonb,
    '{"kind":"root","key":"root:كتب","label":"كتب","total":1}'::jsonb,
    '{"kind":"no-root","key":"no-root","total":1}'::jsonb,
    '{"kind":"unavailable","key":"unavailable","total":1}'::jsonb
  ) $$,
  'Root continuation preserves multi-root membership, whole-group counts and distinct missing annotation groups'
);

select results_eq(
  $$ select page->'rows'->0->'group', page->'rows'->1->'group'
    from public.prototype_quran_vocabulary__library_search('{"limit":1,"group":"chapter"}') as page $$,
  $$ values ('{"kind":"chapter","key":"chapter:1","chapter":1,"total":1}'::jsonb,
    '{"kind":"chapter","key":"chapter:2","chapter":2,"total":3}'::jsonb) $$,
  'Chapter grouping orders by chapter and carries totals spanning page boundaries'
);

create temp table catalogue_pages as
select matching_source, search, public.prototype_quran_vocabulary__library_search(search) as page
from (values
  ('quran-com', '{"limit":1,"sort":"recent"}'::jsonb),
  ('qul', '{"limit":1,"sort":"recent","matching":"qul"}'::jsonb)
) as queries(matching_source, search);

reset role;

update quran_vocabulary_private.library_catalogue set qul_revision = repeat('c', 64);

set local role authenticated;

select results_eq(
  $$ select matching_source, continuation->'rows'->0->>'identity_key', continuation->>'stale'
    from catalogue_pages
    cross join lateral public.prototype_quran_vocabulary__library_search(search || jsonb_build_object(
      'after', page->'rows'->0->>'identity_key', 'revision', page->>'revision'
    )) as continuation
    order by matching_source $$,
  $$ values ('qul'::text, null::text, 'true'::text), ('quran-com'::text, 'ت'::text, null::text) $$,
  'Refreshing QUL annotations invalidates only the QUL continuation'
);

update catalogue_pages
set page = public.prototype_quran_vocabulary__library_search(search);

reset role;

update quran_vocabulary_private.library_catalogue set revision = repeat('d', 64);

set local role authenticated;

select results_eq(
  $$ select matching_source, continuation->>'stale'
    from catalogue_pages
    cross join lateral public.prototype_quran_vocabulary__library_search(search || jsonb_build_object(
      'after', page->'rows'->0->>'identity_key', 'revision', page->>'revision'
    )) as continuation
    order by matching_source $$,
  $$ values ('qul'::text, 'true'::text), ('quran-com'::text, 'true'::text) $$,
  'Refreshing the Foundation catalogue invalidates continuations for both matching sources'
);

set local request.jwt.claims = '{"sub":"20100000-0000-4000-8000-000000000002","is_anonymous":false}';

select results_eq(
  $$ select page->'rows'->0->>'identity_key', page->'rows'->1->>'identity_key'
    from public.prototype_quran_vocabulary__library_search('{"limit":1,"sort":"arabic"}') as page $$,
  $$ values ('ٱ'::text, 'ج'::text) $$,
  'Arabic order puts alif wasla before jim'
);

create temp table saved_page as
select public.prototype_quran_vocabulary__library_search('{"limit":1,"sort":"arabic"}') as page;

reset role;
set local role service_role;

do $$ begin
  perform public.prototype_quran_vocabulary__remove_word('20100000-0000-4000-8000-000000000002', 'ج');
end $$;

reset role;
set local role authenticated;

select is(
  public.prototype_quran_vocabulary__library_search(jsonb_build_object(
    'limit', 1, 'sort', 'arabic', 'after', page->'rows'->0->>'identity_key', 'revision', page->>'revision'
  ))->>'stale',
  'true',
  'Removing a different word invalidates a continuation from the prior library revision'
) from saved_page;

reset role;
delete from quran_vocabulary_private.library_catalogue;
set local role authenticated;

select is(
  public.prototype_quran_vocabulary__library_search('{"sort":"recent"}') ->> 'catalogue_unavailable',
  'true',
  'A missing source snapshot fails explicitly instead of returning incomplete search results'
);

select * from finish();
rollback;
