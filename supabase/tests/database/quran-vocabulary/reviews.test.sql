begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id) values
  ('28500000-0000-4000-8000-000000000001'),
  ('28500000-0000-4000-8000-000000000002');
insert into quran_vocabulary_private.library_occurrences (occurrence, meaning)
select '1:1:' || n, 'Meaning ' || n from generate_series(1,8) n;
insert into public.prototype_quran_vocabulary__known_words
  (user_id, identity_key, identity_version, occurrence, learned_at)
select '28500000-0000-4000-8000-000000000001', 'word' || n, 1, '1:1:' || n,
  now() - n * interval '1 day' from generate_series(1,6) n;

set local role authenticated;
set local request.jwt.claims = '{"sub":"28500000-0000-4000-8000-000000000001","is_anonymous":false}';

select is(
  public.prototype_quran_vocabulary__review_state()->'suggested',
  '["1:1:6","1:1:5","1:1:4","1:1:3","1:1:2"]'::jsonb,
  'Suggests five of the owner’s oldest unreviewed Known words'
);

select public.prototype_quran_vocabulary__start_review(
  '28500000-0000-4000-8000-000000000011', array['1:1:7','1:1:1'], 'guided', 'Europe/London', null
);

select is(
  public.prototype_quran_vocabulary__review_state()->'active',
  '{"id":"28500000-0000-4000-8000-000000000011","words":["1:1:7","1:1:1"],"mode":"guided","attempts":[],"first":null}'::jsonb,
  'A second device can resume a mixed round with the same order and mode'
);

select is(
  public.prototype_quran_vocabulary__start_review(
    '28500000-0000-4000-8000-000000000012', array['1:1:1'], 'mushaf', 'UTC', null
  )->>'id', '28500000-0000-4000-8000-000000000011',
  'Starting on another device returns the existing round without replacing it'
);

select public.prototype_quran_vocabulary__rate_review(
  '28500000-0000-4000-8000-000000000011', '1:1:7', 'missed', true
);

select results_eq(
  $$ select state->'active'->'attempts'->0->>'rating', state->'active'->'attempts'->0->>'hinted',
    state->'items'->0->>'word', state->'items'->0->>'difficult',
    (state->'items'->0->>'due')::date - (state->>'today')::date
    from public.prototype_quran_vocabulary__review_state() state $$,
  $$ values ('missed'::text, 'true'::text, '1:1:7'::text, 'true'::text, 1) $$,
  'A hinted miss saves progress, marks the occurrence difficult and schedules tomorrow'
);

select is(
  public.prototype_quran_vocabulary__rate_review(
    '28500000-0000-4000-8000-000000000011', '1:1:7', 'remembered', false
  )->'attempts',
  public.prototype_quran_vocabulary__review_state()->'active'->'attempts',
  'Replaying a word with a conflicting answer returns the saved first attempt exactly once'
);

select public.prototype_quran_vocabulary__rate_review(
  '28500000-0000-4000-8000-000000000011', '1:1:1', 'skipped', false
);

select results_eq(
  $$ select public.prototype_quran_vocabulary__review_state()->'active',
    jsonb_array_length(public.prototype_quran_vocabulary__review_state()->'items'),
    (select count(*) from public.prototype_quran_vocabulary__known_words) $$,
  $$ values ('null'::jsonb, 1, 6::bigint) $$,
  'Skipping the last word closes the round without scheduling it or changing Known coverage'
);

select public.prototype_quran_vocabulary__start_review(
  '28500000-0000-4000-8000-000000000019', array['1:1:7'], 'guided','Pacific/Auckland',null
);
select results_eq(
  $$ select result->'attempts'->0->>'due', result->'attempts'->0->>'day',
    result->'attempts'->0->>'difficult'
    from public.prototype_quran_vocabulary__rate_review(
      '28500000-0000-4000-8000-000000000019', '1:1:7', 'remembered', false
    ) result $$,
  $$ select ((now() at time zone 'Europe/London')::date + 1)::text,
    (now() at time zone 'Europe/London')::date::text, 'true'::text $$,
  'An early recall reports the unchanged date and difficulty in the original account zone'
);

create function pg_temp.recall_due() returns integer[] language plpgsql as $$
declare
  next_id uuid;
  intervals integer[] := '{}';
  today date := (now() at time zone 'Europe/London')::date;
begin
  for step in 1..6 loop
    update quran_vocabulary_private.prototype_quran_vocabulary__reviews
      set due = today where occurrence = '1:1:7';
    next_id := gen_random_uuid();
    perform public.prototype_quran_vocabulary__start_review(next_id, array['1:1:7'], 'guided', 'UTC', null);
    perform public.prototype_quran_vocabulary__rate_review(next_id, '1:1:7', 'remembered', false);
    intervals := array_append(intervals, (select due - today
      from quran_vocabulary_private.prototype_quran_vocabulary__reviews
      where occurrence = '1:1:7' and not difficult));
  end loop;

  return intervals;
end;
$$;

select is(pg_temp.recall_due(), array[1,3,7,14,30,30],
  'Due recalls clear the miss and grow from one day to a thirty-day ceiling');

select is(
  public.prototype_quran_vocabulary__start_review(
    '28500000-0000-4000-8000-000000000013', array['1:1:7'], 'guided', 'UTC', '28500000-0000-4000-8000-000000000011'
  )->'first'->0->>'rating', 'missed',
  'Retrying the missed subset retains the original answers on another device'
);

update quran_vocabulary_private.prototype_quran_vocabulary__reviews
  set difficult = true, streak = 0, due = current_date - 1 where occurrence = '1:1:7';
select public.prototype_quran_vocabulary__rate_review(
  '28500000-0000-4000-8000-000000000013', '1:1:7', 'remembered', false
);
select is(public.prototype_quran_vocabulary__review_state()->'items'->0->>'difficult', 'true',
  'An extra retry cannot erase a miss even after its due date');

select throws_ok(
  $$ select public.prototype_quran_vocabulary__start_review(
    gen_random_uuid(), array['1:1:1','1:1:1','1:1:99'], 'guided', 'UTC', null
  ) $$, '22023', 'Invalid review selection',
  'An unverified or duplicate selection cannot leave an unfinishable round'
);

select public.prototype_quran_vocabulary__add_review_word('1:1:8');
select public.prototype_quran_vocabulary__add_review_word('1:1:8');

select is(
  public.prototype_quran_vocabulary__review_state()->'suggested',
  '["1:1:7","1:1:8","1:1:6","1:1:5","1:1:4"]'::jsonb,
  'Suggestions prioritise overdue words then unique additions then unreviewed Known words'
);

select public.prototype_quran_vocabulary__start_review(
 '28500000-0000-4000-8000-000000000020', array['1:1:7'], 'guided','UTC',null
);
select public.prototype_quran_vocabulary__end_review('28500000-0000-4000-8000-000000000020');
select is(public.prototype_quran_vocabulary__review_state()->'active','null'::jsonb,
  'Ending a round releases the account to start another selection');

set local request.jwt.claims = '{"sub":"28500000-0000-4000-8000-000000000002","is_anonymous":false}';
select throws_ok(
  $$ select public.prototype_quran_vocabulary__rate_review(
    '28500000-0000-4000-8000-000000000011', '1:1:7', 'remembered', false
  ) $$, 'P0002', 'query returned no rows',
  'Another account cannot replay or retrieve an answer using the round ID'
);

select throws_ok(
  $$ select public.prototype_quran_vocabulary__rate_review(
    '28500000-0000-4000-8000-000000000011', '1:1:7', 'recognised', false
  ) $$, 'P0002', 'query returned no rows',
  'Another account cannot submit recognition to the owner’s round'
);

select public.prototype_quran_vocabulary__add_review_word('1:1:3');
reset role;
delete from auth.users where id = '28500000-0000-4000-8000-000000000001';
select results_eq(
  $$ select count(*), (select count(*) from quran_vocabulary_private.prototype_quran_vocabulary__rounds),
    min(user_id::text) from quran_vocabulary_private.prototype_quran_vocabulary__reviews $$,
  $$ values (1::bigint, 0::bigint, '28500000-0000-4000-8000-000000000002'::text) $$,
  'Deleting an account clears its history and leaves the other account’s review list intact'
);

set local role authenticated;
select public.prototype_quran_vocabulary__start_review(
  '30600000-0000-4000-8000-000000000001', array['1:1:4','1:1:5'], 'guided', 'UTC', null
);

select results_eq(
  $$ select result->'attempts'->0->>'rating', result->'attempts'->0->>'recognised',
            result->'attempts'->0 ? 'due'
     from public.prototype_quran_vocabulary__rate_review(
       '30600000-0000-4000-8000-000000000001', '1:1:4', 'recognised', false
     ) result $$,
  $$ values ('skipped'::text, 'true'::text, false) $$,
  'A first recognition returns a neutral legacy rating and explicit recognition without a due date'
);

select results_eq(
  $$ select state->'suggested' @> '["1:1:4"]', item->'due', item->'difficult'
     from public.prototype_quran_vocabulary__review_state() state,
          jsonb_array_elements(state->'items') item
     where item->>'word' = '1:1:4' $$,
  $$ values (true, 'null'::jsonb, 'false'::jsonb) $$,
  'Recognising a new occurrence leaves it available in Suggested immediately with no due date or miss'
);

select public.prototype_quran_vocabulary__rate_review(
  '30600000-0000-4000-8000-000000000001', '1:1:4', 'missed', true
);

select results_eq(
  $$ select jsonb_array_length(attempts), attempts->0->>'word',
            attempts->0->'recognised', attempts->0->'hinted'
     from (select public.prototype_quran_vocabulary__review_state()->'active'->'attempts' as attempts) r $$,
  $$ values (1, '1:1:4'::text, 'true'::jsonb, 'false'::jsonb) $$,
  'Resuming after a conflicting replay returns only the original recognition'
);

select public.prototype_quran_vocabulary__rate_review(
  '30600000-0000-4000-8000-000000000001', '1:1:5', 'missed', false
);

select public.prototype_quran_vocabulary__start_review(
  '30600000-0000-4000-8000-000000000002', array['1:1:5'], 'guided', 'UTC',
  '30600000-0000-4000-8000-000000000001'
);

select results_eq(
  $$ select result->'first'->0->'recognised', result->'first'->1->>'rating',
            result->'attempts'->0->'recognised'
     from public.prototype_quran_vocabulary__rate_review(
       '30600000-0000-4000-8000-000000000002', '1:1:5', 'recognised', true
     ) result $$,
  $$ values ('true'::jsonb, 'missed'::text, 'true'::jsonb) $$,
  'A recognition on retry keeps the earlier recognition and miss in order'
);

update quran_vocabulary_private.prototype_quran_vocabulary__reviews
  set due = (now() at time zone 'UTC')::date where occurrence in ('1:1:4','1:1:5');
update quran_vocabulary_private.prototype_quran_vocabulary__reviews
  set streak = 2 where occurrence = '1:1:4';

select public.prototype_quran_vocabulary__start_review(
  '30600000-0000-4000-8000-000000000003', array['1:1:4','1:1:5'], 'guided', 'UTC', null
);
select public.prototype_quran_vocabulary__rate_review(
  '30600000-0000-4000-8000-000000000003', '1:1:4', 'recognised', false
);
select public.prototype_quran_vocabulary__rate_review(
  '30600000-0000-4000-8000-000000000003', '1:1:5', 'recognised', false
);

select results_eq(
  $$ select item->>'word', item->'difficult', item->>'due' = state->>'today'
     from public.prototype_quran_vocabulary__review_state() state,
          jsonb_array_elements(state->'items') item
     where item->>'word' in ('1:1:4','1:1:5') order by 1 $$,
  $$ values ('1:1:4'::text, 'false'::jsonb, true), ('1:1:5', 'true'::jsonb, true) $$,
  'Recognition leaves both due today with only the missed occurrence marked difficult'
);

select public.prototype_quran_vocabulary__start_review(
  '30600000-0000-4000-8000-000000000004', array['1:1:4','1:1:5'], 'guided', 'UTC', null
);
select public.prototype_quran_vocabulary__rate_review(
  '30600000-0000-4000-8000-000000000004', '1:1:4', 'remembered', false
);
select public.prototype_quran_vocabulary__rate_review(
  '30600000-0000-4000-8000-000000000004', '1:1:5', 'remembered', false
);

select results_eq(
  $$ select item->>'word', item->'difficult', (item->>'due')::date - (state->>'today')::date
     from public.prototype_quran_vocabulary__review_state() state,
          jsonb_array_elements(state->'items') item
     where item->>'word' in ('1:1:4','1:1:5') order by 1 $$,
  $$ values ('1:1:4'::text, 'false'::jsonb, 7), ('1:1:5', 'false'::jsonb, 1) $$,
  'Scheduled recall after recognition advances the existing streak to seven days and clears the miss at one day'
);

select public.prototype_quran_vocabulary__start_review(
  '30600000-0000-4000-8000-000000000005', array['1:1:4'], 'mushaf', 'UTC', null
);
select throws_ok(
  $$ select public.prototype_quran_vocabulary__rate_review(
    '30600000-0000-4000-8000-000000000005', '1:1:4', 'recognised', false
  ) $$, '22023', 'Invalid review answer',
  'Mushaf practice rejects a recognition rating'
);

select public.prototype_quran_vocabulary__end_review('30600000-0000-4000-8000-000000000005');
select public.prototype_quran_vocabulary__start_review(
  '30600000-0000-4000-8000-000000000006', array['1:1:4','1:1:5'], 'choice', 'UTC', null
);
select public.prototype_quran_vocabulary__rate_review(
  '30600000-0000-4000-8000-000000000006', '1:1:4', 'recognised', false
);

select results_eq(
  $$ select r->>'mode', r->'multipleChoice', r->'attempts'->0->'recognised', r->'words'->>1
     from (select public.prototype_quran_vocabulary__review_state()->'active' as r) active $$,
  $$ values ('guided'::text, 'true'::jsonb, 'true'::jsonb, '1:1:5'::text) $$,
  'Resuming a choice round keeps the recognition and next word with guided mode for older readers'
);

set local role anon;
select throws_ok(
  $$ select public.prototype_quran_vocabulary__rate_review(
    '30600000-0000-4000-8000-000000000001', '1:1:4', 'recognised', false
  ) $$, '42501', 'permission denied for function prototype_quran_vocabulary__rate_review',
  'Unauthenticated callers cannot submit recognition or retrieve a saved answer'
);

select * from finish();
rollback;
