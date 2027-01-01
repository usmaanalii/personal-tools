begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users(id) values
  ('31400000-0000-4000-8000-000000000001'),
  ('31400000-0000-4000-8000-000000000002');

insert into public.prototype_hifz_pages
select id, 'qul-1405h', 2, array[2,1], array[2,5], date '2026-12-20'
from auth.users where id in ('31400000-0000-4000-8000-000000000001','31400000-0000-4000-8000-000000000002');

insert into public.prototype_hifz_completions
  (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, completed_date, mistakes, marks)
select *, date '2026-12-21', date '2026-12-21', 1, '[{"ref":"2:2:6","kind":"Mistake"}]'::jsonb
from public.prototype_hifz_pages where user_id in ('31400000-0000-4000-8000-000000000001','31400000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claim.sub = '31400000-0000-4000-8000-000000000001';

select throws_ok(
  $$insert into public.prototype_hifz__research
    (edition,page,first_aayah,last_aayah,start_date,scheduled_date,ref,word)
    select edition,page,first_aayah,last_aayah,start_date,scheduled_date,'2:2:6','هدى'
    from public.prototype_hifz_completions$$,
  '42501',null,'Disconnected learners cannot queue words'
);

reset role;
insert into public.prototype_hifz__workers(user_id,expires)
select id, now() + interval '1 day' from auth.users where id in
  ('31400000-0000-4000-8000-000000000001','31400000-0000-4000-8000-000000000002');
set local role authenticated;

insert into public.prototype_hifz__research
  (edition,page,first_aayah,last_aayah,start_date,scheduled_date,ref,word)
select edition,page,first_aayah,last_aayah,start_date,scheduled_date,'2:2:6','هدى'
from public.prototype_hifz_completions;

select results_eq(
  $$select ref, suggestion from public.prototype_hifz__research$$,
  $$values ('2:2:6'::text, null::jsonb)$$,
  'The learner queues a marked word without saving a draft'
);

set local request.jwt.claim.sub = '31400000-0000-4000-8000-000000000002';
select is_empty('select job from public.prototype_hifz__research', 'Another account sees no queued words');
set local request.jwt.claim.sub = '31400000-0000-4000-8000-000000000001';
reset role;
savepoint delivery;
update public.prototype_hifz__research set suggestion = '{"answer":"first"}';
select throws_ok($$update public.prototype_hifz__research set suggestion = '{"answer":"later"}'$$,
  '40001',null,'A duplicate delivery cannot replace a suggestion');
rollback to delivery;
update public.prototype_hifz__research set deadline = now() - interval '1 second';
select throws_ok($$update public.prototype_hifz__research set suggestion = '{"answer":"late"}'$$,
  '40001',null,'An expired request refuses a late reply');
rollback to delivery;
set local role authenticated;

savepoint original_marks;
update public.prototype_hifz_completions set marks = '[{"ref":"2:2:5","kind":"Mistake"}]';
select is_empty('select job from public.prototype_hifz__research',
  'Correcting the marks retires the previous word request');
rollback to original_marks;

insert into public.prototype_hifz__drafts
  (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref, edits)
select *, date '2026-12-21', '2:2:6', '{"question":"Which word?","answer":"هدى","personal_note":"My cue"}'::jsonb
from public.prototype_hifz_pages;

select is((select count(*) from public.prototype_hifz__research), 0::bigint,
  'Keeping a draft invalidates the queued revision before another device can deliver');

select results_eq(
  $$select ref, edits->>'personal_note' from public.prototype_hifz__drafts$$,
  $$values ('2:2:6'::text, 'My cue'::text)$$,
  'Only the signed-in learner’s kept prompt belongs to the reading'
);

create temp table original as select id from public.prototype_hifz__drafts;

insert into public.prototype_hifz__drafts
  (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref, edits)
select *, date '2026-12-21', '2:2:6', null::jsonb from public.prototype_hifz_pages
on conflict (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref)
do update set user_id = excluded.user_id, edition = excluded.edition, page = excluded.page,
  first_aayah = excluded.first_aayah, last_aayah = excluded.last_aayah, start_date = excluded.start_date,
  scheduled_date = excluded.scheduled_date, ref = excluded.ref, edits = excluded.edits;

select results_eq(
  $$select id, edits from public.prototype_hifz__drafts$$,
  $$select id, null::jsonb from original$$,
  'Dismissing a kept draft clears private content without changing its retry identity'
);

select throws_ok(
  $$insert into public.prototype_quran_questions_recall__questions
      (user_id, id, edition, page, surah, aayah, word, question)
    select user_id, id, edition, page, 2, 2, ref, 'Stale question' from public.prototype_hifz__drafts$$,
  '40001', null, 'A late save cannot accept a draft dismissed on another device'
);

update public.prototype_hifz__drafts
set edits = '{"question":"Which word?","answer":"هدى","personal_note":"My cue"}';

insert into public.prototype_quran_questions_recall__questions
  (user_id, id, edition, page, surah, aayah, word, question, answer, personal_note)
select user_id, id, edition, page, 2, 2, ref, edits->>'question', edits->>'answer', edits->>'personal_note'
from public.prototype_hifz__drafts;

insert into public.prototype_quran_questions_recall__questions (user_id, id, question)
select auth.uid(), id, 'Retry' from original on conflict (user_id, id) do nothing;

update public.prototype_hifz__drafts set edits = '{"question":"Late edit"}';

select results_eq(
  $$select d.question_id, d.edits, q.question, q.personal_note
    from public.prototype_hifz__drafts d join public.prototype_quran_questions_recall__questions q
      on q.user_id = d.user_id and q.id = d.question_id$$,
  $$select id, null::jsonb, 'Which word?'::text, 'My cue'::text from original$$,
  'Study keeps the accepted content on retry and the planner retains only a link'
);

select throws_ok(
  $$insert into public.prototype_hifz__drafts
      (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref)
    select *, date '2026-12-21', '2:3:2' from public.prototype_hifz_pages$$,
  '42501', null, 'An unmarked word cannot become a reading draft'
);

update public.prototype_hifz_completions set marks = '[]', mistakes = 0;
select is((select question from public.prototype_quran_questions_recall__questions), 'Which word?',
  'Correcting the reading leaves its Study question intact');

set local request.jwt.claim.sub = '31400000-0000-4000-8000-000000000002';
select is_empty($$select * from public.prototype_hifz__drafts$$, 'The second account cannot read another learner’s links');
select throws_ok(
  $$insert into public.prototype_hifz__drafts
    (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref)
    values ('31400000-0000-4000-8000-000000000001','qul-1405h',2,'{2,1}','{2,5}','2026-12-20','2026-12-21','2:2:6')$$,
  '42501', null, 'A learner cannot create a draft for someone else'
);

insert into public.prototype_hifz__drafts
  (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref)
select *, date '2026-12-21', '2:2:6' from public.prototype_hifz_pages;

reset role;
insert into public.prototype_quran_questions_recall__questions (user_id, id, question)
select '31400000-0000-4000-8000-000000000001', id, 'Other learner'
from public.prototype_hifz__drafts where user_id = '31400000-0000-4000-8000-000000000002';
set local role authenticated;

set local request.jwt.claim.sub = '31400000-0000-4000-8000-000000000001';
select is_empty($$update public.prototype_hifz__drafts set edits = null where user_id =
  '31400000-0000-4000-8000-000000000002' returning id$$, 'A different learner cannot change a pending draft');
set local request.jwt.claim.sub = '31400000-0000-4000-8000-000000000002';

select throws_ok(
  $$update public.prototype_hifz__drafts set question_id = id$$,
  '23503', null, 'Links require a Study question owned by this learner'
);

set local role anon;
select throws_ok($$select * from public.prototype_hifz__drafts$$,'42501',null,'Guests cannot read drafts');
select throws_ok($$insert into public.prototype_hifz__drafts default values$$,'42501',null,'Guests cannot write drafts');

reset role;
delete from auth.users where id = '31400000-0000-4000-8000-000000000002';
select results_eq(
  $$select user_id from public.prototype_hifz__drafts where user_id in
    ('31400000-0000-4000-8000-000000000001','31400000-0000-4000-8000-000000000002')$$,
  $$values ('31400000-0000-4000-8000-000000000001'::uuid)$$,
  'Deleting one account removes its dismissal and preserves the other account’s link'
);

select results_eq(
  $$select user_id from public.prototype_hifz__workers where user_id in
    ('31400000-0000-4000-8000-000000000001','31400000-0000-4000-8000-000000000002')$$,
  $$values ('31400000-0000-4000-8000-000000000001'::uuid)$$,
  'Account deletion removes only the deleted worker connection'
);
select ok(exists(select from cron.job where jobname = 'expire-hifz-research'
  and command like '%prototype_hifz__research%'), 'Unkept research has a scheduled purge');

select * from finish();
rollback;
