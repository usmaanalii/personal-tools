create table public.prototype_hifz_completions (
  user_id uuid not null,
  edition text not null,
  page integer not null,
  first_aayah integer[] not null,
  last_aayah integer[] not null,
  start_date date not null,
  scheduled_date date not null,
  completed_date date not null,
  mistakes integer not null default 0,
  constraint nonnegative_mistakes check (mistakes >= 0),
  constraint completion_order check (completed_date >= scheduled_date),
  primary key (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date),
  constraint enrolled_passage foreign key (user_id, edition, page, first_aayah, last_aayah, start_date)
    references public.prototype_hifz_pages on delete cascade
);

alter table public.prototype_hifz_completions enable row level security;
revoke all on public.prototype_hifz_completions from public, anon, authenticated;
grant select, insert on public.prototype_hifz_completions to authenticated;

create policy "Learners read their completions" on public.prototype_hifz_completions
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Learners complete their recitations" on public.prototype_hifz_completions
  for insert to authenticated with check (user_id = (select auth.uid()));
