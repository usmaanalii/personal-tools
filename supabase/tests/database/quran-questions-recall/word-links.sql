begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id) values
  ('22300000-0000-4000-8000-000000000001'),
  ('22300000-0000-4000-8000-000000000002');

insert into public.prototype_quran_questions_recall__questions (user_id, id, question)
values ('22300000-0000-4000-8000-000000000001', '22300000-0000-4000-8000-000000000003', 'Example question');

insert into public.prototype_quran_vocabulary__known_words (user_id, identity_key, identity_version, occurrence)
values ('22300000-0000-4000-8000-000000000001', 'كِتَاب', 1, '2:2:2');

set local role authenticated;
set local request.jwt.claim.sub = '22300000-0000-4000-8000-000000000001';

insert into public.prototype_quran_questions_recall__word_links (user_id, question_id, occurrence)
values (auth.uid(), '22300000-0000-4000-8000-000000000003', '2:2:2');

select results_eq(
  $$ select occurrence from public.prototype_quran_questions_recall__word_links $$,
  $$ values ('2:2:2'::text) $$,
  'The owner can read a link to the original learned occurrence'
);

select throws_ok(
  $$ insert into public.prototype_quran_questions_recall__word_links (user_id, question_id, occurrence)
     values (auth.uid(), '22300000-0000-4000-8000-000000000003', '2:2:3') $$,
  '42501', null,
  'An unconfirmed position cannot be linked'
);

set local request.jwt.claim.sub = '22300000-0000-4000-8000-000000000002';

select is_empty(
  $$ select * from public.prototype_quran_questions_recall__word_links $$,
  'A second learner cannot see the link'
);

delete from public.prototype_quran_questions_recall__word_links;

set local request.jwt.claim.sub = '22300000-0000-4000-8000-000000000001';

select results_eq(
  $$ delete from public.prototype_quran_questions_recall__word_links returning occurrence $$,
  $$ values ('2:2:2'::text) $$,
  'Only the owner can remove the link'
);

select results_eq(
  $$ select question from public.prototype_quran_questions_recall__questions $$,
  $$ values ('Example question'::text) $$,
  'Unlinking preserves the question'
);

select * from finish();
rollback;
