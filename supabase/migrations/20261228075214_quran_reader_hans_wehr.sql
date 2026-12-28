create table public.quran_reader_hans_wehr (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id integer not null check (id > 0),
  word text not null,
  definition text not null,
  spelling text not null,
  family text,
  primary key (owner_id, id)
);

create index on public.quran_reader_hans_wehr (owner_id, spelling);
create index on public.quran_reader_hans_wehr (owner_id, family);

alter table public.quran_reader_hans_wehr enable row level security;
revoke all on public.quran_reader_hans_wehr from public, anon, authenticated;
grant select on public.quran_reader_hans_wehr to authenticated;
create policy read_own_dictionary on public.quran_reader_hans_wehr
  for select to authenticated using (owner_id = (select auth.uid()));

create function public.quran_reader_hans_wehr_lookup(lemma text, root text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select case when exists (select from public.quran_reader_hans_wehr) then
    coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'word', word, 'definition', definition,
      'match', case when spelling = lemma then 'headword' else 'root' end
    ) order by spelling = lemma desc, id), '[]'::jsonb)
  end
  from public.quran_reader_hans_wehr
  where spelling = lemma or family = root
$$;

revoke all on function public.quran_reader_hans_wehr_lookup(text, text) from public, anon, authenticated;
grant execute on function public.quran_reader_hans_wehr_lookup(text, text) to authenticated;
