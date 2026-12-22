create collation if not exists public.prototype_quran_vocabulary__arabic_order (
  provider = icu, locale = 'ar-u-ks-level1', deterministic = false
);

create schema if not exists quran_vocabulary_private;

create table if not exists quran_vocabulary_private.library_occurrences (
  occurrence text primary key,
  meaning text,
  annotations_available boolean not null default false,
  roots text[] not null default '{}',
  grammar text[] not null default '{}'
);

grant usage on schema quran_vocabulary_private to authenticated;
grant select on quran_vocabulary_private.library_occurrences to authenticated;

create table if not exists quran_vocabulary_private.library_catalogue (
  singleton boolean primary key default true check (singleton),
  revision text not null check (revision ~ '^[0-9a-f]{64}$')
);

grant select on quran_vocabulary_private.library_catalogue to authenticated;

create table if not exists quran_vocabulary_private.library_revisions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null
);

alter table quran_vocabulary_private.library_revisions enable row level security;
drop policy if exists library_revision_owner on quran_vocabulary_private.library_revisions;
create policy library_revision_owner on quran_vocabulary_private.library_revisions
  for select to authenticated using ((select auth.uid()) = user_id);
grant select on quran_vocabulary_private.library_revisions to authenticated;

create or replace function quran_vocabulary_private.advance_library_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid;
begin
  if tg_op = 'UPDATE' and (
    (old.removal_id is not null and new.removal_id is not null)
    or (old.identity_key, old.occurrence, old.learned_at, old.removal_id)
      is not distinct from (new.identity_key, new.occurrence, new.learned_at, new.removal_id)
  ) then
    return null;
  end if;

  if tg_op = 'INSERT' and new.removal_id is not null then
    return null;
  end if;

  if tg_op = 'DELETE' and old.removal_id is not null then
    return null;
  end if;

  owner_id := case when tg_op = 'DELETE' then old.user_id else new.user_id end;

  insert into quran_vocabulary_private.library_revisions as owner (user_id, revision)
  select id, 1 from auth.users where id = owner_id
  on conflict (user_id) do update set revision = owner.revision + 1;

  return null;
end;
$$;

revoke all on function quran_vocabulary_private.advance_library_revision() from public;

create or replace trigger advance_library_revision
  after insert or update or delete on public.prototype_quran_vocabulary__known_words
  for each row execute function quran_vocabulary_private.advance_library_revision();

create or replace function public.prototype_quran_vocabulary__library_search(search jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with library_revision as (
    select coalesce((
      select revision from quran_vocabulary_private.library_revisions
      where user_id = (select auth.uid())
        and (select auth.jwt()->>'is_anonymous') = 'false'
    ), 0)::text || ':' || (select catalogue.revision from quran_vocabulary_private.library_catalogue as catalogue) as revision
  ),
  terms as (
    select coalesce(btrim(search->>'q'), '') as query,
      U&'[\064b-\065f\0670\06df-\06e4\06e7\06e8\06ea-\06ed]' as vowel_marks
  ),
  visible_words as not materialized (
    select identity_key, occurrence, learned_at, split_part(occurrence, ':', 1)::int as chapter,
      case search->>'sort'
        when 'oldest' then extract(epoch from date_trunc('milliseconds', learned_at))
        when 'arabic' then 0
        else -extract(epoch from date_trunc('milliseconds', learned_at))
      end as time_order,
      (case when search->>'sort' = 'arabic' then identity_key else '' end)
        collate public.prototype_quran_vocabulary__arabic_order as arabic_order
    from public.prototype_quran_vocabulary__known_words
    where user_id = (select auth.uid())
      and removal_id is null
      and (select auth.jwt()->>'is_anonymous') = 'false'
  ),
  matched_words as not materialized (
    select identity_key, visible_words.occurrence, learned_at, time_order, arabic_order,
      coalesce(annotations_available, false) as annotations_available, roots, chapter
    from visible_words
    cross join terms
    left join quran_vocabulary_private.library_occurrences as source
      on source.occurrence = case
        when terms.query <> '' or search ? 'grammar' or search ? 'root' or search->>'group' = 'root'
        then visible_words.occurrence
      end
    where (search->>'chapter' is null or chapter = (search->>'chapter')::int)
      and (
        terms.query = ''
        or strpos(
          regexp_replace(normalize(identity_key, NFC), vowel_marks, '', 'g'),
          nullif(regexp_replace(normalize(terms.query, NFC), vowel_marks, '', 'g'), '')
        ) > 0
        or strpos(lower(meaning collate pg_catalog."und-x-icu"),
          lower(terms.query collate pg_catalog."und-x-icu")) > 0
      )
      and (
        not coalesce(annotations_available, false)
        or (
          (search->>'grammar' is null or search->>'grammar' = any(grammar))
          and (
            search->>'root' is null
            or exists (
              select 1 from unnest(roots) as root
              where regexp_replace(normalize(root, NFC), vowel_marks, '', 'g') =
                regexp_replace(normalize(search->>'root', NFC), vowel_marks, '', 'g')
            )
          )
        )
      )
  ),
  grouped_memberships as materialized (
    select matched_words.*, group_key,
      case
        when search->>'group' = 'chapter' then chapter
        when group_key = 'no-root' then 1
        when group_key = 'unavailable' then 2
        else 0
      end as group_order,
      (case when starts_with(group_key, 'root:') then substr(group_key, 6) else '' end)
        collate pg_catalog."ar-x-icu" as root_order
    from matched_words
    cross join lateral unnest(case
      when search->>'group' = 'chapter' then array['chapter:' || chapter]
      when not annotations_available then array['unavailable']
      when coalesce(cardinality(roots), 0) = 0 then array['no-root']
      else array(select distinct 'root:' || root from unnest(roots) as root)
    end) as group_key
    where search->>'group' in ('chapter', 'root')
  ),
  memberships as not materialized (
    select matched_words.*, ''::text as group_key, 0 as group_order,
      ''::text collate pg_catalog."ar-x-icu" as root_order
    from matched_words
    where search->>'group' is null
    union all
    select * from grouped_memberships
  ),
  boundary as (
    select group_order, root_order, time_order, arabic_order
    from memberships
    where identity_key = search->>'after'
      and group_key = coalesce(search->>'afterGroup', '')
  ),
  group_counts as (
    select group_key, count(*) as total
    from grouped_memberships
    group by group_key
  ),
  page as (
    select identity_key, occurrence, learned_at, group_key, group_order, root_order, time_order, arabic_order
    from memberships
    where (
      search->>'after' is null
      or (group_order, root_order, time_order, arabic_order, identity_key collate pg_catalog."C") >
        (select group_order, root_order, time_order, arabic_order, search->>'after' from boundary)
    )
    order by group_order, root_order, time_order, arabic_order, identity_key collate pg_catalog."C"
    limit least(100, greatest(1, coalesce((search->>'limit')::int, 50))) + 1
  )
  select case when revision is null then '{"catalogue_unavailable":true}'::jsonb
  when (search ? 'revision' and search->>'revision' is distinct from revision)
    or (search ? 'after' and not exists (select 1 from boundary))
  then '{"stale":true}'::jsonb else jsonb_build_object(
    'revision', revision,
    'rows', coalesce((
      select jsonb_agg(
        jsonb_build_object('identity_key', identity_key, 'occurrence', occurrence,
          'learned_at', learned_at, 'meaning', meaning)
        || case when group_key = '' then '{}'::jsonb else
          jsonb_build_object('group', jsonb_strip_nulls(jsonb_build_object(
            'key', group_key,
            'kind', case
              when search->>'group' = 'chapter' then 'chapter'
              when group_order = 0 then 'root'
              else group_key
            end,
            'chapter', case when search->>'group' = 'chapter' then group_order end,
            'label', nullif(root_order, ''),
            'total', total
          ))) end
        order by group_order, root_order, time_order, arabic_order, identity_key collate pg_catalog."C")
      from page left join group_counts using (group_key)
      left join quran_vocabulary_private.library_occurrences using (occurrence)
    ), '[]'::jsonb),
    'total_learned', total_learned,
    'chapters', chapters,
    'has_unavailable_annotations', (search ? 'grammar' or search ? 'root') and
      exists (select 1 from matched_words where not annotations_available)
  ) end
  from library_revision
  cross join (
    select count(*) as total_learned,
      coalesce(jsonb_agg(distinct chapter order by chapter), '[]'::jsonb) as chapters
    from visible_words
  ) as facets;
$$;

revoke all on function public.prototype_quran_vocabulary__library_search(jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.prototype_quran_vocabulary__library_search(jsonb)
  to authenticated;
