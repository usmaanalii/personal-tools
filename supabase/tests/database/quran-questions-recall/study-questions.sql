begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

select ok(
  to_regclass('public.prototype_study_questions') is null
  and to_regclass('public.prototype_study_word_links') is null
  and to_regprocedure('public.append_qaf_images(uuid,jsonb)') is null,
  'The old question, word link and Qaf image endpoints are absent'
);

insert into auth.users (id) values
  ('21700000-0000-4000-8000-000000000001'),
  ('21700000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claim.sub = '21700000-0000-4000-8000-000000000001';

select lives_ok(
  $$ insert into public.prototype_quran_questions_recall__questions
      (id, user_id, question, edition, page, surah, aayah, word, image_data, image_description, passages)
    values (
      '21700000-0000-4000-8000-000000000003', '21700000-0000-4000-8000-000000000001',
      'How does this begin?', 'foundation-1441h', 320, 20, 119, '20:119:1',
      'data:image/png;base64,AAAA', 'A synthetic diagram',
      '[{"surah":1,"start":6,"end":7},{"surah":2,"start":6,"end":6,"location":{"edition":"qul-1421h","page":3,"occurrence":1}}]'
    ) $$,
  'An owner can save a Quran Foundation word, a second passage and a described image'
);

select results_eq(
  $$ select surah, aayah, word, edition, page, image_description, passages from public.prototype_quran_questions_recall__questions $$,
  $$ values (20, 119, '20:119:1'::text, 'foundation-1441h'::text, 320, 'A synthetic diagram'::text,
    '[{"surah":1,"start":6,"end":7},{"surah":2,"start":6,"end":6,"location":{"edition":"qul-1421h","page":3,"occurrence":1}}]'::jsonb) $$,
  'The owner reads the original location, added passage and image description'
);

select throws_ok(
  $$ insert into public.prototype_quran_questions_recall__questions (id, user_id, question, passages)
     values ('21700000-0000-4000-8000-000000000005', '21700000-0000-4000-8000-000000000001',
       'A reversed range', '[{"surah":1,"start":7,"end":6}]') $$,
  '23514', null,
  'The database rejects a reversed confirmed range'
);

select throws_ok(
  $$ insert into public.prototype_quran_questions_recall__questions (id, user_id, question, passages)
     values ('21700000-0000-4000-8000-000000000005', '21700000-0000-4000-8000-000000000001',
       'An incomplete location', '[{"surah":2,"start":6,"end":6,"location":{"edition":"qul-1421h"}}]') $$,
  '23514', null,
  'The database rejects a passage location with an edition but no page'
);

select throws_ok(
  $$ insert into public.prototype_quran_questions_recall__questions (id, user_id, question, passages)
     values ('21700000-0000-4000-8000-000000000005', '21700000-0000-4000-8000-000000000001',
       'A range with a word occurrence', '[{"surah":2,"start":6,"end":7,"location":{"edition":"qul-1421h","page":3,"occurrence":1}}]') $$,
  '23514', null,
  'The database requires a single aayah for a saved word occurrence'
);

select lives_ok(
  $$ update public.prototype_quran_questions_recall__questions
     set display_title = 'An updated title', answer = 'A private answer'
     where id = '21700000-0000-4000-8000-000000000003' $$,
  'The database accepts an owner’s update to the display title and answer'
);

select results_eq(
  $$ update public.prototype_quran_questions_recall__questions
     set passages = passages || '[{"surah":20,"start":119,"end":119}]'::jsonb,
         image_data = 'data:image/png;base64,AQID', image_description = 'Two openings'
     where id = '21700000-0000-4000-8000-000000000003'
     returning passages -> -1, image_data, image_description, answer $$,
  $$ values ('{"surah":20,"start":119,"end":119}'::jsonb, 'data:image/png;base64,AQID'::text,
             'Two openings'::text, 'A private answer'::text) $$,
  'An owner can add a passage and replace the described image on a saved answer'
);

select throws_ok(
  $$ update public.prototype_quran_questions_recall__questions set question = 'Replacement question' $$,
  '42501', null,
  'Client edits cannot overwrite the original question'
);

select results_eq(
  $$ update public.prototype_quran_questions_recall__questions
     set topics = array['Review', 'معاني'], personal_note = 'Review this tomorrow.', favourite = true
     where id = '21700000-0000-4000-8000-000000000003'
     returning topics, personal_note, favourite, answer $$,
  $$ values (array['Review', 'معاني']::text[], 'Review this tomorrow.'::text, true, 'A private answer'::text) $$,
  'Topics, notes and favourites persist alongside the original answer'
);

set local request.jwt.claim.sub = '21700000-0000-4000-8000-000000000002';
select is_empty(
  $$ update public.prototype_quran_questions_recall__questions set answer = 'A changed answer'
     where id = '21700000-0000-4000-8000-000000000003' returning id $$,
  'The second account cannot edit the owner’s answer'
);

select is_empty(
  $$ select * from public.prototype_quran_questions_recall__questions $$,
  'The second account cannot list the owner’s questions or images'
);

select is_empty(
  $$ select image_data from public.prototype_quran_questions_recall__questions
     where id = '21700000-0000-4000-8000-000000000003' $$,
  'Knowing a question ID does not expose the image to the second account'
);

select throws_ok(
  $$ insert into public.prototype_quran_questions_recall__questions (id, user_id, question)
     values ('21700000-0000-4000-8000-000000000004',
       '21700000-0000-4000-8000-000000000001', 'Another user’s entry') $$,
  '42501', null,
  'The second account cannot create an entry for the owner'
);

select is_empty(
  $$ delete from public.prototype_quran_questions_recall__questions
     where id = '21700000-0000-4000-8000-000000000003' returning id $$,
  'The second account cannot remove the owner’s question'
);

reset role;
set local role anon;
reset request.jwt.claim.sub;

select throws_ok(
  $$ select * from public.prototype_quran_questions_recall__questions $$,
  '42501', null,
  'A guest cannot read saved questions or images'
);

select throws_ok(
  $$ insert into public.prototype_quran_questions_recall__questions (id, user_id, question)
     values ('21700000-0000-4000-8000-000000000004',
       '21700000-0000-4000-8000-000000000001', 'Guest question') $$,
  '42501', null,
  'A guest cannot create saved questions'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '21700000-0000-4000-8000-000000000001';

select lives_ok(
  $$ insert into public.prototype_quran_questions_recall__questions
     (id, user_id, question, image_data, image_description)
     values ('21700000-0000-4000-8000-000000000004', '21700000-0000-4000-8000-000000000001',
       'An unlinked question', 'data:image/png;base64,AAAA', 'A synthetic diagram') $$,
  'The owner can save a question with an image and no passage'
);

select results_eq(
  $$ delete from public.prototype_quran_questions_recall__questions
     where id = '21700000-0000-4000-8000-000000000004' returning image_description $$,
  $$ values ('A synthetic diagram'::text) $$,
  'Deleting an unlinked question returns its image description'
);

select lives_ok(
  $$ insert into public.prototype_quran_questions_recall__questions
     (id, user_id, question, edition, page, surah, aayah, word, passages)
     values (gen_random_uuid(), auth.uid(), 'Which word?', 'qul-1405h', 121, 5, 77, '5:77:1',
       '[{"surah":5,"start":78,"end":78,"location":{"edition":"qul-1405h","page":121}}]') $$,
  'An owner can save a 1405H word and an additional 1405H passage'
);

reset role;
delete from auth.users where id = '21700000-0000-4000-8000-000000000001';

select is_empty(
  $$ select * from public.prototype_quran_questions_recall__questions
     where id = '21700000-0000-4000-8000-000000000003' $$,
  'Account deletion removes the question and its image'
);

select * from finish();
rollback;
