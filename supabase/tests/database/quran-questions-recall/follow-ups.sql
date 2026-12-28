begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id) values
  ('21900000-0000-4000-8000-000000000001'),
  ('21900000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claim.sub = '21900000-0000-4000-8000-000000000001';

insert into public.prototype_quran_questions_recall__questions (user_id, id, question)
values ('21900000-0000-4000-8000-000000000001', '21900000-0000-4000-8000-000000000003', 'What changes in the next aayah?');

select results_eq(
  $$ insert into public.prototype_quran_questions_recall__questions (user_id, id, question, parent_id)
     values ('21900000-0000-4000-8000-000000000001', '21900000-0000-4000-8000-000000000004',
       'What is the second opening?', '21900000-0000-4000-8000-000000000003')
     returning question, parent_id $$,
  $$ values ('What is the second opening?'::text, '21900000-0000-4000-8000-000000000003'::uuid) $$,
  'An owner saves a standalone follow-up with its parent'
);

select lives_ok(
  $$ delete from public.prototype_quran_questions_recall__questions
     where id = '21900000-0000-4000-8000-000000000003' $$,
  'An owner can remove the parent of a follow-up'
);

select results_eq(
  $$ select question, parent_id from public.prototype_quran_questions_recall__questions
     where id = '21900000-0000-4000-8000-000000000004' $$,
  $$ values ('What is the second opening?'::text, null::uuid) $$,
  'The follow-up remains readable after its parent is removed'
);

select throws_ok(
  $$ insert into public.prototype_quran_questions_recall__questions (user_id, id, question, parent_id)
     values
       ('21900000-0000-4000-8000-000000000001', '21900000-0000-4000-8000-000000000005',
        'First follow-up', '21900000-0000-4000-8000-000000000006'),
       ('21900000-0000-4000-8000-000000000001', '21900000-0000-4000-8000-000000000006',
        'Second follow-up', '21900000-0000-4000-8000-000000000005') $$,
  '23503', null,
  'A single insert cannot create two follow-ups that point to each other'
);

set local request.jwt.claim.sub = '21900000-0000-4000-8000-000000000002';

select throws_ok(
  $$ insert into public.prototype_quran_questions_recall__questions (user_id, id, question, parent_id)
     values ('21900000-0000-4000-8000-000000000002', '21900000-0000-4000-8000-000000000007',
       'Cross-account follow-up', '21900000-0000-4000-8000-000000000004') $$,
  '23503', null,
  'A second account cannot link its follow-up to an owned question'
);

select * from finish();
rollback;
