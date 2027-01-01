-- One immutable identity per listening session, including multi-surah selections.
create table public.prototype_hifdh_companion__sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  edition text not null check (edition in ('qul-1405h', 'qul-1421h', 'foundation-1441h')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  active_ms bigint not null check (active_ms >= 0),
  reads jsonb not null check (jsonb_typeof(reads) = 'array' and jsonb_array_length(reads) <= 114),
  hints text[] not null default '{}',
  mistakes text[] not null default '{}',
  primary key (user_id, id),
  check (active_ms <= extract(epoch from ended_at - started_at) * 1000),
  check (mistakes <@ hints)
);

create index hifdh_session_history on public.prototype_hifdh_companion__sessions
  (user_id, edition, ended_at desc, id);

-- Surah 0 is the account default. A null override restores inheritance.
create table public.prototype_hifdh_companion__thresholds (
  user_id uuid not null references auth.users(id) on delete cascade,
  surah smallint not null check (surah between 0 and 114),
  threshold smallint check (threshold between 0 and 999),
  primary key (user_id, surah),
  check (surah <> 0 or threshold is not null)
);

alter table public.prototype_hifdh_companion__sessions enable row level security;
alter table public.prototype_hifdh_companion__thresholds enable row level security;

revoke all on public.prototype_hifdh_companion__sessions,
  public.prototype_hifdh_companion__thresholds from public, anon, authenticated;
grant select, insert, update on public.prototype_hifdh_companion__sessions,
  public.prototype_hifdh_companion__thresholds to authenticated;

create policy own_sessions on public.prototype_hifdh_companion__sessions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy own_thresholds on public.prototype_hifdh_companion__thresholds
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
