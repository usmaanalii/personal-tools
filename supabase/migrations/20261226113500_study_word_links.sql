create table public.prototype_study_word_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  question_id uuid not null,
  occurrence text not null,
  unique (user_id, question_id, occurrence),
  foreign key (user_id, question_id)
    references public.prototype_study_questions (user_id, id) on delete cascade
);

alter table public.prototype_study_word_links enable row level security;
revoke all on public.prototype_study_word_links from public, anon, authenticated;
grant select, delete, insert (user_id, question_id, occurrence)
  on public.prototype_study_word_links to authenticated;

create policy study_word_links_read on public.prototype_study_word_links
  for select to authenticated using (user_id = (select auth.uid()));

create policy study_word_links_create on public.prototype_study_word_links
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (
      select from public.prototype_quran_vocabulary__known_words known
      where known.user_id = (select auth.uid())
        and known.occurrence = prototype_study_word_links.occurrence
        and known.removal_id is null
    )
  );

create policy study_word_links_remove on public.prototype_study_word_links
  for delete to authenticated using (user_id = (select auth.uid()));
