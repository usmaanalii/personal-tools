create table public.quran_mushaf_edition (
  singleton boolean primary key default true check (singleton),
  revision integer not null default 0,
  checkpoint text,
  unpublished jsonb not null default '[]'::jsonb,
  last_synced_at timestamptz
);

create table public.quran_mushaf_pages (
  number integer primary key check (number between 1 and 604),
  projection jsonb not null
);

alter table public.quran_mushaf_edition enable row level security;
alter table public.quran_mushaf_pages enable row level security;

revoke all on public.quran_mushaf_edition, public.quran_mushaf_pages from public, anon, authenticated, service_role;
grant select, update on public.quran_mushaf_edition to service_role;
grant select, insert, delete on public.quran_mushaf_pages to service_role;

insert into public.quran_mushaf_edition default values;

create function public.quran_mushaf_read_page(page_number integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('page', page.projection, 'last_synced_at', edition.last_synced_at)
  from public.quran_mushaf_pages as page
  cross join public.quran_mushaf_edition as edition
  where page.number = page_number;
$$;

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
    delete from public.quran_mushaf_pages;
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
      );
end;
$$;

revoke all on function public.quran_mushaf_read_page(integer) from public, anon, authenticated;
revoke all on function public.quran_mushaf_publish_edition(integer, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.quran_mushaf_read_page(integer) to service_role;
grant execute on function public.quran_mushaf_publish_edition(integer, text, jsonb, jsonb) to service_role;
