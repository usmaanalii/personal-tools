begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

insert into auth.users (id) values ('21900000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claim.sub = '21900000-0000-4000-8000-000000000001';

select results_eq(
  $$ insert into public.prototype_quran_questions_recall__questions (user_id, id, question, capture_details)
     values (
       '21900000-0000-4000-8000-000000000001', '21900000-0000-4000-8000-000000000003',
       'How do the openings differ?', '{
         "summary":"Remember both pairs.",
         "qaf_works":["Example lexicon"],
         "blocks":[{"kind":"chart","label":"Recall","points":[{"label":"First","value":4}]},{"kind":"text","text":"Rest"}],
         "unlinked_references":[{"reference":"1:2","word":"بسم","message":"Word unavailable · Unlinked"}]
       }'
     )
     returning capture_details ->> 'summary', capture_details -> 'qaf_works' ->> 0,
       capture_details -> 'blocks' -> 0 ->> 'kind', capture_details -> 'blocks' -> 1 ->> 'kind',
       capture_details -> 'unlinked_references' -> 0 ->> 'reference' $$,
  $$ values ('Remember both pairs.'::text, 'Example lexicon'::text, 'chart'::text, 'text'::text, '1:2'::text) $$,
  'A capture retains its summary, reported Qaf work, visual order and unresolved reference'
);

select throws_ok(
  $$ insert into public.prototype_quran_questions_recall__questions (user_id, id, question, capture_details)
     values (
       '21900000-0000-4000-8000-000000000001', '21900000-0000-4000-8000-000000000004',
       'A question with an unsafe attachment',
       '{"summary":"","qaf_works":[],"blocks":[{"kind":"image","label":"Image","description":"Fallback",
          "attachment":"data:image/svg+xml;base64,AAAA"}]}'
     ) $$,
  '23514', null,
  'The database rejects an SVG data URL in a captured answer'
);

select * from finish();
rollback;
