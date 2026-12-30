-- Preserve the original server save time. Unknown historical times stay null.
alter table public.prototype_hifz_completions
  add column image_added_at timestamptz,
  add column recited_at timestamptz,
  add column recited_timezone text,
  add column recited_period text,
  add column time_source text,
  add column full_page boolean,
  add constraint recital_time check (
    case
      when time_source is null then recited_at is null and recited_period is null and recited_timezone is null
      when time_source = 'approximate' then recited_at is null and recited_period is not null
        and recited_period in ('Morning','Afternoon','Evening','Night') and recited_timezone is not null
      when time_source in ('manual','just_now') then recited_at is not null and recited_period is null
        and recited_timezone is not null and (recited_at at time zone recited_timezone)::date = completed_date
      else false
    end
  );

-- Derive full-page eligibility from the exact edition's published bounds.
create function public.prototype_hifz__classify_reading() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.full_page := hifz_private.page_bounds(new.edition, new.page) =
    int4range(new.first_aayah[1]*1000 + new.first_aayah[2], new.last_aayah[1]*1000 + new.last_aayah[2], '[]');
  return new;
end;
$$;
revoke all on function public.prototype_hifz__classify_reading() from public, anon, authenticated, service_role;
create trigger classify_reading before insert or update of recited_at, recited_period
  on public.prototype_hifz_completions for each row execute function public.prototype_hifz__classify_reading();

-- The existing owner-only update policy applies to corrections too.
alter policy "Learners log their own repetitions" on public.prototype_hifz_completions
  rename to "Learners correct their own readings";
grant update (completed_date, marks, mistakes, image_added_at, recited_at, recited_period,
              recited_timezone, time_source) on public.prototype_hifz_completions to authenticated;

-- Keep dated repetitions independent so older clients cannot undo them with salah.
drop policy "Learners record their own salah passages" on public.prototype_hifz__salah;
create policy "Learners record their own salah passages" on public.prototype_hifz__salah
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.prototype_hifz_completions c
      where (c.user_id, c.edition, c.page, c.first_aayah, c.last_aayah, c.start_date, c.scheduled_date)
          = (prototype_hifz__salah.user_id, prototype_hifz__salah.edition, prototype_hifz__salah.page,
             prototype_hifz__salah.first_aayah, prototype_hifz__salah.last_aayah,
             prototype_hifz__salah.start_date, prototype_hifz__salah.scheduled_date)
        and recited_date >= c.completed_date
    )
  );

create table public.prototype_hifz__repeats (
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

alter table public.prototype_hifz__repeats enable row level security;
revoke all on public.prototype_hifz__repeats from public, anon, authenticated;
grant select, insert on public.prototype_hifz__repeats to authenticated;

create policy "Learners see their own repeats passages" on public.prototype_hifz__repeats
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Learners record their own repeats passages" on public.prototype_hifz__repeats
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.prototype_hifz_completions c
      where (c.user_id, c.edition, c.page, c.first_aayah, c.last_aayah, c.start_date, c.scheduled_date)
          = (prototype_hifz__repeats.user_id, prototype_hifz__repeats.edition, prototype_hifz__repeats.page,
             prototype_hifz__repeats.first_aayah, prototype_hifz__repeats.last_aayah,
             prototype_hifz__repeats.start_date, prototype_hifz__repeats.scheduled_date)
        and recited_date >= c.completed_date
    )
  );

alter table public.prototype_hifz__repeats add constraint assigned_portion check (
  public.hifz_valid_aayah(from_aayah) and public.hifz_valid_aayah(to_aayah)
  and first_aayah <= from_aayah and from_aayah <= to_aayah and to_aayah <= last_aayah
);

grant delete on public.prototype_hifz__repeats to authenticated;

create policy "Learners undo their own repeats passages" on public.prototype_hifz__repeats
  for delete to authenticated using (user_id = (select auth.uid()));
