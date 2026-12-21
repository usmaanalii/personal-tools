begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

set local role authenticated;
set local request.jwt.claims = '{"sub":"19500000-0000-4000-8000-000000000001","app_metadata":{"design_review_owner":true}}';

select lives_ok(
  $$ insert into public.design_history__decisions
    (id, record_id, question_id, answer_id, answer_label, rationale, evidence_revisions)
    values ('19500000-0000-4000-8000-000000000002', 'vocabulary-reading-and-learning',
      'word-lookup', 'bottom-sheet', 'Use the word bottom panel', 'Keep the mushaf visible',
      array[repeat('a', 40)]) $$,
  'The owner can publish a decision'
);

select throws_ok(
  $$ update public.design_history__decisions set rationale = 'Changed retroactively' $$,
  '42501', 'permission denied for table design_history__decisions',
  'The owner cannot rewrite a published decision'
);

set local request.jwt.claims = '{"sub":"19500000-0000-4000-8000-000000000003","user_metadata":{"design_review_owner":true}}';

select throws_ok(
  $$ insert into public.design_history__decisions
    (id, record_id, question_id, answer_id, answer_label, rationale, evidence_revisions)
    values ('19500000-0000-4000-8000-000000000003', 'vocabulary-reading-and-learning',
      'word-lookup', 'bottom-sheet', 'Use the word bottom panel', '', array[repeat('a', 40)]) $$,
  '42501', 'new row violates row-level security policy for table "design_history__decisions"',
  'A signed-in reader cannot publish with a self-assigned owner claim'
);

reset role;
set local role anon;
set local request.jwt.claims = '{}';

select results_eq(
  $$ select answer_id, rationale from public.design_history__decisions $$,
  $$ values ('bottom-sheet'::text, 'Keep the mushaf visible'::text) $$,
  'A signed-out reader can read the published choice and rationale'
);

select throws_ok(
  $$ insert into public.design_history__decisions
    (id, record_id, question_id, answer_id, answer_label, rationale, evidence_revisions)
    values ('19500000-0000-4000-8000-000000000004', 'vocabulary-reading-and-learning',
      'word-lookup', 'defer', 'Defer this decision', '', array[repeat('a', 40)]) $$,
  '42501', 'permission denied for table design_history__decisions',
  'A signed-out reader cannot publish'
);

select * from finish();
rollback;
