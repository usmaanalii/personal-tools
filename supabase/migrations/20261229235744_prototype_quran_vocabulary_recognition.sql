-- Older readers accept only three ratings. Keep recognition distinct in storage
-- and project it as a neutral skip with an explicit flag at the RPC boundary.
create or replace function quran_vocabulary_private.prototype_quran_vocabulary__client_attempts(
  attempts jsonb
) returns jsonb language sql immutable strict security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(
    case when answer->>'rating' = 'recognised'
      then answer || '{"rating":"skipped","recognised":true}'::jsonb
      else answer
    end order by position
  ), '[]'::jsonb)
  from jsonb_array_elements(attempts) with ordinality as a(answer, position)
$$;

revoke all on function quran_vocabulary_private.prototype_quran_vocabulary__client_attempts from public, anon;
grant execute on function quran_vocabulary_private.prototype_quran_vocabulary__client_attempts to authenticated;

create or replace function quran_vocabulary_private.prototype_quran_vocabulary__round_json(
  r quran_vocabulary_private.prototype_quran_vocabulary__rounds
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'words', r.words, 'mode', r.mode,
    'attempts', quran_vocabulary_private.prototype_quran_vocabulary__client_attempts(r.attempts),
    'first', quran_vocabulary_private.prototype_quran_vocabulary__client_attempts(r.first_attempts))
$$;

create or replace function public.prototype_quran_vocabulary__rate_review(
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
    or (rating = 'recognised' and saved.mode <> 'guided')
    or rating is null or rating not in ('missed','remembered','skipped','recognised') or hinted is null then
    raise exception 'Invalid review answer' using errcode = '22023';
  end if;

  today := (now() at time zone saved.zone)::date;
  outcome := jsonb_build_object('word', word, 'rating', rating, 'hinted', hinted,
    'at', now(), 'day', today);

  if rating = 'recognised' then
    perform public.prototype_quran_vocabulary__add_review_word(word);
  elsif rating = 'missed' and saved.first_attempts is null then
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

  if rating in ('remembered', 'missed') then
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
