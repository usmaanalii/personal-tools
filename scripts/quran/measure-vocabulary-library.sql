\set ON_ERROR_STOP on
\pset pager off
begin;

insert into auth.users (id)
select ('19900000-0000-4000-8000-' || lpad(size::text, 12, '0'))::uuid
from (values (50), (500), (5000)) as sizes(size);

create temp table library_fixture on commit drop as
select word,
  'أ' || translate(word::text, '0123456789', 'ابتثجحخدذر') as identity_key,
  (1 + word % 10)::text || ':' || (1 + word / 100)::text || ':' ||
    (1 + (word / 10) % 10)::text as occurrence
from generate_series(1, 5000) as words(word);

insert into public.prototype_quran_vocabulary__known_words
  (user_id, identity_key, identity_version, occurrence, learned_at)
select ('19900000-0000-4000-8000-' || lpad(size::text, 12, '0'))::uuid,
  identity_key, 1, occurrence, '2026-12-01T00:00:00Z'::timestamptz + (word / 3) * interval '1 second'
from (values (50), (500), (5000)) as sizes(size)
join library_fixture on word <= size;

insert into quran_vocabulary_private.library_catalogue (revision, qul_revision)
values (repeat('a', 64), repeat('b', 64));

insert into quran_vocabulary_private.library_occurrences
  (occurrence, meaning, annotations_available, roots, grammar)
select occurrence, case when word % 8 = 0 then 'mercy' else 'book' end,
  word % 7 <> 0,
  case when word % 9 = 0 then array['رحم', 'كتب']
       when word % 4 = 0 then array['كتب']
       else array['رحم'] end,
  case when word % 3 = 0 then array['verb'] else array['noun'] end
from library_fixture;

insert into quran_vocabulary_private.library_qul_annotations (occurrence, roots, grammar)
select occurrence,
  case when word % 8 = 0 then array['كتب', 'رحم'] else array['كتب'] end,
  case when word % 3 = 0 then array['verb'] else array['noun'] end
from library_fixture
where word % 7 <> 0;

analyze public.prototype_quran_vocabulary__known_words;
analyze quran_vocabulary_private.library_occurrences;
analyze quran_vocabulary_private.library_qul_annotations;

set local role authenticated;

\timing on

select format(
  'set local request.jwt.claims = %L;
   select %L as workload, jsonb_array_length(payload->''rows'') as rows,
     payload->>''total_learned'' as learned, octet_length(payload::text) as rpc_bytes
   from public.prototype_quran_vocabulary__library_search(%L) as payload;
   explain (analyze, buffers, summary, timing off)
   select public.prototype_quran_vocabulary__library_search(%L);',
  jsonb_build_object('sub', '19900000-0000-4000-8000-' || lpad(size::text, 12, '0'),
    'is_anonymous', false),
  size || ' words / ' || label, search, search
)
from (values (50), (500), (5000)) as sizes(size)
cross join (values
  ('recent', '{"sort":"recent","limit":50}'::jsonb),
  ('oldest and meaning filter', '{"sort":"oldest","q":"mercy","limit":50}'::jsonb),
  ('chapter groups, Arabic sort', '{"sort":"arabic","group":"chapter","limit":50}'::jsonb),
  ('Foundation root groups', '{"sort":"recent","group":"root","limit":50}'::jsonb),
  ('QUL root groups, grammar and root filters',
    '{"sort":"recent","group":"root","matching":"qul","grammar":"noun","root":"كتب","limit":50}'::jsonb)
) as workloads(label, search)
order by size, label
\gexec

-- Build the follow-up input from a genuine 50th row, using 49 as the zero-based index.
set local request.jwt.claims =
  '{"sub":"19900000-0000-4000-8000-000000005000","is_anonymous":false}';

select jsonb_build_object('sort', 'recent', 'group', 'root', 'matching', 'qul',
  'limit', 50, 'revision', payload->>'revision',
  'after', payload->'rows'->49->>'identity_key',
  'afterGroup', payload->'rows'->49->'group'->>'key') as cursor_input
from public.prototype_quran_vocabulary__library_search(
  '{"sort":"recent","group":"root","matching":"qul","limit":50}'
) as payload
\gset

select '5000 words / QUL root group continuation' as workload,
  jsonb_array_length(payload->'rows') as rows,
  payload->>'total_learned' as learned,
  octet_length(payload::text) as rpc_bytes
from public.prototype_quran_vocabulary__library_search(:'cursor_input') as payload;

explain (analyze, buffers, summary, timing off)
select public.prototype_quran_vocabulary__library_search(:'cursor_input');

-- Expand the installed SQL body under the same owner role to see the plan
-- below the outer RPC Result node. The body currently names its one argument search.
set local search_path = '';
select format('prepare library_body(jsonb) as %s',
  regexp_replace(prosrc, '\msearch\M', '$1', 'g'))
from pg_catalog.pg_proc
where oid = 'public.prototype_quran_vocabulary__library_search(jsonb)'::regprocedure
\gexec

explain (analyze, buffers, summary, timing off)
execute library_body('{"sort":"recent","group":"root","limit":50}');
deallocate library_body;

rollback;
