create or replace function public.quran_mushaf_publish_edition(
  expected_revision integer,
  next_checkpoint text,
  next_pages jsonb,
  next_unpublished jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if next_pages is not null and jsonb_array_length(next_pages) <> 604 then
    raise exception 'A complete Mushaf edition requires 604 pages' using errcode = '22023';
  end if;

  update public.quran_mushaf_edition
  set revision = revision + 1,
      checkpoint = next_checkpoint,
      unpublished = next_unpublished,
      last_synced_at = now()
  where revision = expected_revision
    and (next_pages is not null or checkpoint is not null);

  if not found then
    raise exception 'The Mushaf edition revision changed' using errcode = '40001';
  end if;

  if next_pages is not null or next_unpublished <> '[]'::jsonb then
    delete from public.quran_mushaf_pages
    where number is not null;
  end if;

  if next_pages is not null and next_unpublished = '[]'::jsonb then
    insert into public.quran_mushaf_pages (number, projection)
    select (value->>'number')::integer, value
    from jsonb_array_elements(next_pages);
  end if;

  update public.quran_mushaf_page_one
  set revision = revision + 1,
      retained = jsonb_build_object(
        'checkpoint', next_checkpoint,
        'page', (select projection - 'number' - 'decorations' - 'fontSha256' from public.quran_mushaf_pages where number = 1),
        'unpublished', next_unpublished
      )
  where singleton;
end;
$$;
