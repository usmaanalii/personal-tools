-- Older clients can still resume the round as guided recall.
alter table quran_vocabulary_private.prototype_quran_vocabulary__rounds
  add column multiple_choice boolean not null default false
  check (not multiple_choice or mode = 'guided');

create or replace function quran_vocabulary_private.prototype_quran_vocabulary__round_json(
  r quran_vocabulary_private.prototype_quran_vocabulary__rounds
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'words', r.words, 'mode', r.mode,
    'attempts', quran_vocabulary_private.prototype_quran_vocabulary__client_attempts(r.attempts),
    'first', quran_vocabulary_private.prototype_quran_vocabulary__client_attempts(r.first_attempts))
    || case when r.multiple_choice then '{"multipleChoice":true}'::jsonb else '{}'::jsonb end
$$;

create or replace function public.prototype_quran_vocabulary__start_review(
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
    (id, words, mode, multiple_choice, first_attempts, zone)
  values (round_id, selection, case when practice_mode = 'choice' then 'guided' else practice_mode end,
    practice_mode = 'choice', original, coalesce((
      select zone from quran_vocabulary_private.prototype_quran_vocabulary__rounds
      where user_id = auth.uid() order by started_at limit 1
    ), time_zone))
  returning * into saved;

  return quran_vocabulary_private.prototype_quran_vocabulary__round_json(saved);
end;
$$;
