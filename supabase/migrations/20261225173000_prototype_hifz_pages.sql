create table public.prototype_hifz_pages (
  user_id uuid not null references auth.users(id) on delete cascade,
  edition text not null,
  page integer not null,
  first_aayah integer[] not null,
  last_aayah integer[] not null,
  start_date date not null,
  primary key (user_id, edition, page, first_aayah, last_aayah, start_date)
);

alter table public.prototype_hifz_pages enable row level security;
revoke all on public.prototype_hifz_pages from public, anon, authenticated;
grant select, insert on public.prototype_hifz_pages to authenticated;

create policy "Learners read their pages" on public.prototype_hifz_pages
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Learners start their pages" on public.prototype_hifz_pages
  for insert to authenticated with check (user_id = (select auth.uid()));

alter table public.prototype_hifz_pages
  add constraint ordered_passage check (first_aayah <= last_aayah);

-- Aayah counts by surah from the 604 bundled QUL 1421H pages.
create function public.hifz_valid_aayah(reference integer[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(array_dims(reference) = '[1:2]' and reference[2] between 1 and (array[
    7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,
    112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,
    54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,
    14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,
    29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,
    11,8,3,9,5,4,7,3,6,3,5,4,5,6
  ])[reference[1]], false)
$$;
revoke execute on function public.hifz_valid_aayah(integer[]) from public, anon;
grant execute on function public.hifz_valid_aayah(integer[]) to authenticated;

alter table public.prototype_hifz_pages
  add constraint known_edition check (edition in ('qul-1421h', 'foundation-1441h')),
  add constraint valid_page check (page between 1 and 604),
  add constraint valid_passage check (
    public.hifz_valid_aayah(first_aayah) and public.hifz_valid_aayah(last_aayah)
  );
