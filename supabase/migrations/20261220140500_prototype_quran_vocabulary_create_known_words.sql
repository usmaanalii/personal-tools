create table public.prototype_quran_vocabulary__known_words (
  user_id uuid not null references auth.users (id) on delete cascade,
  identity_key text not null,
  identity_version integer not null,
  occurrence text not null,
  learned_at timestamptz not null default clock_timestamp(),
  removal_id uuid,
  primary key (user_id, identity_key)
);

alter table public.prototype_quran_vocabulary__known_words enable row level security;
revoke all on public.prototype_quran_vocabulary__known_words from public, anon, authenticated;
grant select on public.prototype_quran_vocabulary__known_words to authenticated;
grant select, insert, update on public.prototype_quran_vocabulary__known_words to service_role;

create policy known_words_owner_read on public.prototype_quran_vocabulary__known_words
  for select to authenticated
  using ((select auth.uid()) = user_id and removal_id is null);

create function public.prototype_quran_vocabulary__learn_word(
  owner_id uuid,
  word_key text,
  word_version integer,
  word_occurrence text
)
returns public.prototype_quran_vocabulary__known_words
language plpgsql
set search_path = ''
as $$
declare
  saved public.prototype_quran_vocabulary__known_words;
begin
  -- Serialize even when the first learning transaction has yet to create the row.
  perform pg_advisory_xact_lock(hashtextextended('quran vocabulary:' || owner_id || ':' || word_key, 0));

  insert into public.prototype_quran_vocabulary__known_words as known (
    user_id, identity_key, identity_version, occurrence
  )
  values (owner_id, word_key, word_version, word_occurrence)
  on conflict (user_id, identity_key) do update set
    occurrence = case when known.removal_id is null then known.occurrence else excluded.occurrence end,
    identity_version = case when known.removal_id is null then known.identity_version else excluded.identity_version end,
    learned_at = case when known.removal_id is null then known.learned_at else clock_timestamp() end,
    removal_id = null
  returning known.* into saved;

  return saved;
end;
$$;

revoke all on function public.prototype_quran_vocabulary__learn_word(uuid, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.prototype_quran_vocabulary__learn_word(uuid, text, integer, text)
  to service_role;

create function public.prototype_quran_vocabulary__remove_word(
  owner_id uuid,
  word_key text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  receipt uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('quran vocabulary:' || owner_id || ':' || word_key, 0));

  update public.prototype_quran_vocabulary__known_words as known
  set removal_id = coalesce(known.removal_id, gen_random_uuid())
  where known.user_id = owner_id and known.identity_key = word_key
  returning known.removal_id into receipt;

  return receipt;
end;
$$;

revoke all on function public.prototype_quran_vocabulary__remove_word(uuid, text)
  from public, anon, authenticated;
grant execute on function public.prototype_quran_vocabulary__remove_word(uuid, text)
  to service_role;

create function public.prototype_quran_vocabulary__undo_remove_word(
  owner_id uuid,
  word_key text,
  expected_removal_id uuid
)
returns public.prototype_quran_vocabulary__known_words
language plpgsql
set search_path = ''
as $$
declare
  restored public.prototype_quran_vocabulary__known_words;
begin
  perform pg_advisory_xact_lock(hashtextextended('quran vocabulary:' || owner_id || ':' || word_key, 0));

  update public.prototype_quran_vocabulary__known_words as known
  set removal_id = null
  where known.user_id = owner_id
    and known.identity_key = word_key
    and known.removal_id = expected_removal_id
  returning known.* into restored;

  if not found then
    return null;
  end if;

  return restored;
end;
$$;

revoke all on function public.prototype_quran_vocabulary__undo_remove_word(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.prototype_quran_vocabulary__undo_remove_word(uuid, text, uuid)
  to service_role;

create function public.prototype_quran_vocabulary__known_keys(candidates text[])
returns setof text
language sql
stable
set search_path = ''
as $$
  select identity_key
  from public.prototype_quran_vocabulary__known_words
  where identity_key = any(candidates)
    and user_id = (select auth.uid());
$$;

revoke all on function public.prototype_quran_vocabulary__known_keys(text[])
  from public, anon, authenticated;
grant execute on function public.prototype_quran_vocabulary__known_keys(text[])
  to authenticated;
