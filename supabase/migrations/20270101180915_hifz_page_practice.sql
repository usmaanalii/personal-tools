-- A practice can precede the first reading. Keep the reading FK for linked attempts.
alter table public.prototype_hifz__repeats
  alter column scheduled_date drop not null,
  add constraint practice_page foreign key
    (user_id, edition, page, first_aayah, last_aayah, start_date)
    references public.prototype_hifz_pages on delete cascade;

create policy "Learners practise their own pages without a reading"
  on public.prototype_hifz__repeats for insert to authenticated
  with check (user_id = (select auth.uid()) and scheduled_date is null);
