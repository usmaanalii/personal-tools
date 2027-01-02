create table public.prototype_hifz__drafts (
  user_id uuid not null,
  edition text not null,
  page integer not null,
  first_aayah integer[] not null,
  last_aayah integer[] not null,
  start_date date not null,
  scheduled_date date not null,
  ref text not null,
  id uuid not null default gen_random_uuid(),
  unique (user_id, id),
  edits jsonb,
  question_id uuid,
  constraint accepted_draft check (question_id is null or (question_id = id and edits is null)),
  constraint draft_question foreign key (user_id, question_id)
    references public.prototype_quran_questions_recall__questions (user_id, id) on delete cascade,
  primary key (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref),
  constraint draft_reading foreign key (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date)
    references public.prototype_hifz_completions on delete cascade
);

alter table public.prototype_hifz__drafts enable row level security;
revoke all on public.prototype_hifz__drafts from public, anon, authenticated;
grant select,
  insert (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref, edits),
  update (user_id, edition, page, first_aayah, last_aayah, start_date, scheduled_date, ref, edits, question_id)
  on public.prototype_hifz__drafts to authenticated;

create policy "Learners revise their own drafts" on public.prototype_hifz__drafts
  for update to authenticated using (user_id = (select auth.uid()) and question_id is null)
  with check (user_id = (select auth.uid()));

create policy "Learners read their own drafts" on public.prototype_hifz__drafts
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Learners keep their own drafts" on public.prototype_hifz__drafts
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Only marked words can be kept" on public.prototype_hifz__drafts
  as restrictive for all to authenticated using (true)
  with check (exists (
    select 1 from public.prototype_hifz_completions c
    where (c.user_id, c.edition, c.page, c.first_aayah, c.last_aayah, c.start_date, c.scheduled_date)
      = (prototype_hifz__drafts.user_id, prototype_hifz__drafts.edition, prototype_hifz__drafts.page,
         prototype_hifz__drafts.first_aayah, prototype_hifz__drafts.last_aayah,
         prototype_hifz__drafts.start_date, prototype_hifz__drafts.scheduled_date)
      and c.marks @> jsonb_build_array(jsonb_build_object('ref', prototype_hifz__drafts.ref))
  ));

create function public.prototype_hifz__link_question() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  draft public.prototype_hifz__drafts;
begin
  select * into draft from public.prototype_hifz__drafts
    where user_id = new.user_id and id = new.id for update;

  if not found then return new; end if;

  if draft.edition is distinct from new.edition or draft.ref is distinct from new.word
    or draft.edits->>'question' is distinct from new.question
    or draft.edits->>'answer' is distinct from new.answer
    or draft.edits->>'personal_note' is distinct from new.personal_note then
    raise exception 'Draft changed' using errcode = '40001';
  end if;

  update public.prototype_hifz__drafts
    set edits = null, question_id = new.id
    where user_id = new.user_id and id = new.id;
  return new;
end;
$$;

revoke all on function public.prototype_hifz__link_question() from public, anon, authenticated;

create trigger link_reading_draft
after insert on public.prototype_quran_questions_recall__questions
for each row when (new.word is not null)
execute function public.prototype_hifz__link_question();
