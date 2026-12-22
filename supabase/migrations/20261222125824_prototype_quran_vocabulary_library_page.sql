create function public.prototype_quran_vocabulary__library_page(
  page_limit integer,
  after_key text
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with visible_words as not materialized (
    select identity_key, occurrence, learned_at
    from public.prototype_quran_vocabulary__known_words
    where user_id = (select auth.uid())
      and removal_id is null
      and (select auth.jwt()->>'is_anonymous') = 'false'
  ),
  page as (
    select identity_key, occurrence, learned_at
    from visible_words
    where after_key is null or identity_key collate pg_catalog."C" > after_key
    order by identity_key collate pg_catalog."C"
    limit least(100, greatest(1, coalesce(page_limit, 50))) + 1
  )
  select jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(to_jsonb(page) order by identity_key collate pg_catalog."C") from page
    ), '[]'::jsonb),
    'total_learned', (select count(*) from visible_words)
  );
$$;

revoke all on function public.prototype_quran_vocabulary__library_page(integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.prototype_quran_vocabulary__library_page(integer, text)
  to authenticated;
