create table public.quran_reader_dictionary_flags (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dictionary text not null check (dictionary in ('hans-wehr', 'lane', 'mufradat')),
  position text not null check (position ~ '^[1-9][0-9]*:[1-9][0-9]*:[1-9][0-9]*$'),
  arabic text not null,
  lookups jsonb not null check (jsonb_typeof(lookups) = 'array'),
  articles jsonb not null check (jsonb_typeof(articles) = 'array'),
  status text not null,
  note text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (owner_id, dictionary, position)
);

revoke all on public.quran_reader_dictionary_flags from public, anon, authenticated;
grant select, insert, update, delete on public.quran_reader_dictionary_flags to authenticated;

alter table public.quran_reader_dictionary_flags enable row level security;

create policy "Readers manage their own dictionary flags"
  on public.quran_reader_dictionary_flags for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
