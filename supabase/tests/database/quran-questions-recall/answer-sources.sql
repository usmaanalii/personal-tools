begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id) values ('21900000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claim.sub = '21900000-0000-4000-8000-000000000001';

insert into public.prototype_quran_questions_recall__questions (user_id, id, question, answer)
values (
  '21900000-0000-4000-8000-000000000001', '21900000-0000-4000-8000-000000000003',
  'What follows?', 'Compare the openings.'
);

select results_eq(
  $$ update public.prototype_quran_questions_recall__questions set answer_support = '{
    "quotation": "The second opening",
    "memory_cue": "Recall the second pair.",
    "sources": [
      {
        "id": "21900000-0000-4000-8000-000000000005",
        "kind": "book",
        "book": "Study guide",
        "author": "Example Author",
        "locator": "Page 14"
      },
      {
        "id": "21900000-0000-4000-8000-000000000006",
        "kind": "web",
        "url": "https://example.test/sample-reference"
      }
    ]
  }'
  returning answer_support ->> 'quotation', answer_support ->> 'memory_cue',
            answer_support -> 'sources' -> 0 ->> 'locator', answer_support -> 'sources' -> 1 ->> 'url' $$,
  $$ values ('The second opening'::text, 'Recall the second pair.'::text, 'Page 14'::text, 'https://example.test/sample-reference'::text) $$,
  'An owner saves distinct quotation and recall fields with a book and web citation'
);

update public.prototype_quran_questions_recall__questions
  set answer_support = jsonb_set(answer_support, '{sources,0,checked}', 'true');

select results_eq(
  $$ update public.prototype_quran_questions_recall__questions set answer = 'Compare the final words.'
     returning answer_support -> 'sources' -> 0 ->> 'checked',
               answer_support -> 'sources' -> 0 ->> 'book' $$,
  $$ values ('false'::text, 'Study guide'::text) $$,
  'Changing the supported answer clears the check and retains the citation'
);

select throws_ok(
  $$ update public.prototype_quran_questions_recall__questions set answer_support = jsonb_set(
       answer_support, '{sources,1,url}', '"javascript:alert(1)"'
     ) $$,
  '23514', null,
  'The database rejects a JavaScript URL in a web citation'
);

create temporary table previous_answer_revision as
  select answer_revision from public.prototype_quran_questions_recall__questions;

update public.prototype_quran_questions_recall__questions set answer = 'Read the passage again.';

select is_empty(
  $$ update public.prototype_quran_questions_recall__questions set answer_support = jsonb_set(
       answer_support, '{sources,0,checked}', 'true'
     )
     where answer_revision = (select answer_revision from previous_answer_revision)
     returning id $$,
  'A source check for a superseded answer revision updates no rows'
);

select * from finish();
rollback;
