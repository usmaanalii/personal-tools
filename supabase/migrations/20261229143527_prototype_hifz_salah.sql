-- Leave the order of existing same-day reviews unknown.
alter table public.prototype_hifz_completions add column recorded_at timestamptz;
alter table public.prototype_hifz_completions alter column recorded_at set default clock_timestamp();

create table public.prototype_hifz__salah (
  user_id uuid not null,
  edition text not null,
  page integer not null,
  first_aayah integer[] not null,
  last_aayah integer[] not null,
  start_date date not null,
  scheduled_date date not null,
  recited_date date not null,
  from_aayah integer[] not null,
  to_aayah integer[] not null,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (user_id, edition, page, first_aayah, last_aayah, start_date,
               recited_date, from_aayah, to_aayah),
  constraint source_reading foreign key
    (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date)
    references public.prototype_hifz_completions on delete cascade
);

alter table public.prototype_hifz__salah enable row level security;
revoke all on public.prototype_hifz__salah from public, anon, authenticated;
grant select, insert on public.prototype_hifz__salah to authenticated;

create policy "Learners see their own salah passages" on public.prototype_hifz__salah
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Learners record their own salah passages" on public.prototype_hifz__salah
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.prototype_hifz_completions c
      where (c.user_id, c.edition, c.page, c.first_aayah, c.last_aayah, c.start_date, c.scheduled_date)
          = (prototype_hifz__salah.user_id, prototype_hifz__salah.edition, prototype_hifz__salah.page,
             prototype_hifz__salah.first_aayah, prototype_hifz__salah.last_aayah,
             prototype_hifz__salah.start_date, prototype_hifz__salah.scheduled_date)
        and recited_date between c.completed_date and c.completed_date + 1
    )
  );

alter table public.prototype_hifz__salah add constraint assigned_portion check (
  public.hifz_valid_aayah(from_aayah) and public.hifz_valid_aayah(to_aayah)
  and first_aayah <= from_aayah and from_aayah <= to_aayah and to_aayah <= last_aayah
);

grant delete on public.prototype_hifz__salah to authenticated;

create policy "Learners undo their own salah passages" on public.prototype_hifz__salah
  for delete to authenticated using (user_id = (select auth.uid()));
