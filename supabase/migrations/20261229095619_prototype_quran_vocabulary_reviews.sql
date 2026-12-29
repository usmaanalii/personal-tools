create table quran_vocabulary_private.prototype_quran_vocabulary__rounds (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id uuid not null,
  words text[] not null check (cardinality(words) between 1 and 200),
  mode text not null check (mode in ('guided', 'mushaf')),
  zone text not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  attempts jsonb not null default '[]',
  first_attempts jsonb,
  primary key (user_id, id)
);

create unique index vocabulary_active_round
  on quran_vocabulary_private.prototype_quran_vocabulary__rounds (user_id) where ended_at is null;

alter table quran_vocabulary_private.prototype_quran_vocabulary__rounds enable row level security;
create policy review_round_owner on quran_vocabulary_private.prototype_quran_vocabulary__rounds
  for all to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt())->>'is_anonymous' = 'false');
grant select, insert, update on quran_vocabulary_private.prototype_quran_vocabulary__rounds to authenticated;

create function quran_vocabulary_private.prototype_quran_vocabulary__round_json(
  r quran_vocabulary_private.prototype_quran_vocabulary__rounds
) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'words', r.words, 'mode', r.mode,
    'attempts', r.attempts, 'first', r.first_attempts)
$$;
revoke all on function quran_vocabulary_private.prototype_quran_vocabulary__round_json from public, anon;
grant execute on function quran_vocabulary_private.prototype_quran_vocabulary__round_json to authenticated;

create index vocabulary_first_round on quran_vocabulary_private.prototype_quran_vocabulary__rounds (user_id, started_at);

create table quran_vocabulary_private.prototype_quran_vocabulary__reviews (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  occurrence text not null,
  added_at timestamptz not null default now(),
  streak integer not null default 0 check (streak >= 0),
  due date,
  difficult boolean not null default false,
  primary key (user_id, occurrence)
);

alter table quran_vocabulary_private.prototype_quran_vocabulary__reviews enable row level security;
create policy review_owner on quran_vocabulary_private.prototype_quran_vocabulary__reviews
  for all to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt())->>'is_anonymous' = 'false');
grant select, insert, update on quran_vocabulary_private.prototype_quran_vocabulary__reviews to authenticated;

create function public.prototype_quran_vocabulary__review_state()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with calendar as (
    select (now() at time zone coalesce((
      select zone from quran_vocabulary_private.prototype_quran_vocabulary__rounds
      where user_id = (select auth.uid()) order by started_at limit 1
    ), 'UTC'))::date as today
  )
  select jsonb_build_object('today', (select today from calendar), 'items', array(
    select jsonb_build_object('word', occurrence, 'due', due, 'difficult', difficult)
    from quran_vocabulary_private.prototype_quran_vocabulary__reviews
    where user_id = (select auth.uid())
    order by due, difficult desc, added_at, occurrence
  ), 'active', (
    select quran_vocabulary_private.prototype_quran_vocabulary__round_json(r)
    from quran_vocabulary_private.prototype_quran_vocabulary__rounds r
    where user_id = (select auth.uid()) and ended_at is null
  ), 'suggested', array(
    select occurrence from (
      select occurrence, due, difficult, added_at, false as from_known
      from quran_vocabulary_private.prototype_quran_vocabulary__reviews
      where user_id = (select auth.uid()) and (due is null or due <= (select today from calendar))
      union all
      select k.occurrence, null, false, k.learned_at, true
      from public.prototype_quran_vocabulary__known_words k
      where k.user_id = (select auth.uid()) and k.removal_id is null
        and (select auth.jwt()->>'is_anonymous') = 'false'
        and not exists (
          select from quran_vocabulary_private.prototype_quran_vocabulary__reviews r
          where r.user_id = k.user_id and r.occurrence = k.occurrence
        )
    ) candidates join quran_vocabulary_private.library_occurrences using (occurrence)
    where btrim(meaning) <> ''
    order by due, difficult desc, from_known, added_at, occurrence limit 5
  ))
$$;

revoke all on function public.prototype_quran_vocabulary__review_state() from public, anon;
grant execute on function public.prototype_quran_vocabulary__review_state() to authenticated;

create function public.prototype_quran_vocabulary__start_review(
  round_id uuid, selection text[], practice_mode text, time_zone text, retry_of uuid
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  saved quran_vocabulary_private.prototype_quran_vocabulary__rounds;
  original jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('vocabulary review:' || auth.uid(), 0));

  select * into saved from quran_vocabulary_private.prototype_quran_vocabulary__rounds
  where user_id = auth.uid() and (ended_at is null or id = round_id)
  order by ended_at nulls first limit 1;

  if found then
    return quran_vocabulary_private.prototype_quran_vocabulary__round_json(saved);
  end if;

  if array_ndims(selection) is distinct from 1 or array_lower(selection, 1) <> 1
    or cardinality(selection) not between 1 and 200 or cardinality(selection) <> (
      select count(*) from quran_vocabulary_private.library_occurrences
      where occurrence = any(selection) and btrim(meaning) <> ''
    ) or not exists (select from pg_timezone_names where name = time_zone) then
    raise exception 'Invalid review selection' using errcode = '22023';
  end if;

  if retry_of is not null then
    select coalesce(first_attempts, attempts) into strict original
    from quran_vocabulary_private.prototype_quran_vocabulary__rounds r
    where user_id = auth.uid() and id = retry_of and ended_at is not null
      and selection = array(select a->>'word' from jsonb_array_elements(r.attempts) a
                            where a->>'rating' = 'missed');
  end if;

  insert into quran_vocabulary_private.prototype_quran_vocabulary__rounds
    (id, words, mode, first_attempts, zone)
  values (round_id, selection, practice_mode, original, coalesce((
    select zone from quran_vocabulary_private.prototype_quran_vocabulary__rounds
    where user_id = auth.uid() order by started_at limit 1
  ), time_zone))
  returning * into saved;

  return quran_vocabulary_private.prototype_quran_vocabulary__round_json(saved);
end;
$$;

revoke all on function public.prototype_quran_vocabulary__start_review from public, anon;
grant execute on function public.prototype_quran_vocabulary__start_review to authenticated;

create function public.prototype_quran_vocabulary__rate_review(
  round_id uuid, word text, rating text, hinted boolean
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  saved quran_vocabulary_private.prototype_quran_vocabulary__rounds;
  today date;
  outcome jsonb;
begin
  select * into strict saved from quran_vocabulary_private.prototype_quran_vocabulary__rounds
  where user_id = auth.uid() and id = round_id for update;

  if saved.attempts @> jsonb_build_array(jsonb_build_object('word', word)) then
    return quran_vocabulary_private.prototype_quran_vocabulary__round_json(saved);
  end if;

  if saved.ended_at is not null or word is distinct from saved.words[jsonb_array_length(saved.attempts) + 1]
    or rating is null or rating not in ('missed','remembered','skipped') or hinted is null then
    raise exception 'Invalid review answer' using errcode = '22023';
  end if;

  today := (now() at time zone saved.zone)::date;
  outcome := jsonb_build_object('word', word, 'rating', rating, 'hinted', hinted,
    'at', now(), 'day', today);

  if rating = 'missed' and saved.first_attempts is null then
    insert into quran_vocabulary_private.prototype_quran_vocabulary__reviews (occurrence, difficult, due)
    values (word, true, today + 1)
    on conflict (user_id, occurrence) do update
      set difficult = true, streak = 0, due = excluded.due;
  elsif rating = 'remembered' and saved.first_attempts is null then
    insert into quran_vocabulary_private.prototype_quran_vocabulary__reviews as card (occurrence, streak, due)
    values (word, 1, today + 1)
    on conflict (user_id, occurrence) do update
      set difficult = false, streak = card.streak + 1,
          due = today + (array[1,3,7,14,30])[least(card.streak + 1, 5)]
      where card.due is null or card.due <= today;
  end if;

  if rating <> 'skipped' then
    select outcome || jsonb_build_object('due', due, 'difficult', difficult) into strict outcome
    from quran_vocabulary_private.prototype_quran_vocabulary__reviews
    where user_id = auth.uid() and occurrence = word;
  end if;

  update quran_vocabulary_private.prototype_quran_vocabulary__rounds
  set attempts = attempts || outcome,
      ended_at = case when jsonb_array_length(attempts) + 1 = cardinality(words) then now() end
  where user_id = auth.uid() and id = round_id returning * into saved;

  return quran_vocabulary_private.prototype_quran_vocabulary__round_json(saved);
end;
$$;

revoke all on function public.prototype_quran_vocabulary__rate_review from public, anon;
grant execute on function public.prototype_quran_vocabulary__rate_review to authenticated;

create function public.prototype_quran_vocabulary__add_review_word(word text)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select from quran_vocabulary_private.library_occurrences
                 where occurrence = word and btrim(meaning) <> '') then
    raise exception 'Invalid review word' using errcode = '22023';
  end if;

  insert into quran_vocabulary_private.prototype_quran_vocabulary__reviews (occurrence)
  values (word) on conflict do nothing;

  return word;
end;
$$;

revoke all on function public.prototype_quran_vocabulary__add_review_word from public, anon;
grant execute on function public.prototype_quran_vocabulary__add_review_word to authenticated;

create function public.prototype_quran_vocabulary__end_review(round_id uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  ended uuid;
begin
  update quran_vocabulary_private.prototype_quran_vocabulary__rounds
  set ended_at = coalesce(ended_at, now())
  where user_id = auth.uid() and id = round_id returning id into strict ended;

  return ended;
end;
$$;

revoke all on function public.prototype_quran_vocabulary__end_review from public, anon;
grant execute on function public.prototype_quran_vocabulary__end_review to authenticated;
