begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id) values
  ('21900000-0000-4000-8000-000000000001');

set local role authenticated;
set local request.jwt.claim.sub = '21900000-0000-4000-8000-000000000001';

insert into public.prototype_quran_questions_recall__questions (user_id, id, question, answer)
values (
  '21900000-0000-4000-8000-000000000001', '21900000-0000-4000-8000-000000000003',
  'What follows?', 'The first answer'
);

update public.prototype_quran_questions_recall__questions set answer = 'The first correction';
update public.prototype_quran_questions_recall__questions set answer = 'The current answer';

select results_eq(
  $$ select answer, archived_answers -> 0 ->> 'answer', archived_answers -> 1 ->> 'answer',
            (archived_answers -> 0 ->> 'superseded_at')::timestamptz is not null,
            (archived_answers -> 1 ->> 'superseded_at')::timestamptz is not null
     from public.prototype_quran_questions_recall__questions $$,
  $$ values ('The current answer'::text, 'The first correction'::text, 'The first answer'::text, true, true) $$,
  'Corrections retain dated copies of the previous answers, newest first'
);

create temporary table removed_question as
  select user_id, id, question, answer, archived_answers
  from public.prototype_quran_questions_recall__questions;
delete from public.prototype_quran_questions_recall__questions;

select results_eq(
  $$ insert into public.prototype_quran_questions_recall__questions (user_id, id, question, answer, archived_answers)
     select user_id, id, question, answer, archived_answers from removed_question
     returning archived_answers $$,
  $$ select archived_answers from removed_question $$,
  'Restoring a removed question preserves its answer history'
);

select throws_ok(
  $$ insert into public.prototype_quran_questions_recall__questions (user_id, id, question, archived_answers)
     values (
       '21900000-0000-4000-8000-000000000001', '21900000-0000-4000-8000-000000000004',
       'A question with invalid revision data', '[{"answer":"Old answer","superseded_at":"yesterday"}]'
     ) $$,
  '23514', null,
  'The database rejects yesterday as a revision timestamp'
);

select * from finish();
rollback;
