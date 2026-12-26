alter table public.prototype_hifz_completions
  add column marks jsonb not null default '[]' check (jsonb_typeof(marks) = 'array'),
  add column repetitions integer not null default 0 check (repetitions between 0 and 3);

grant update (repetitions) on public.prototype_hifz_completions to authenticated;

create policy "Learners log their own repetitions" on public.prototype_hifz_completions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
