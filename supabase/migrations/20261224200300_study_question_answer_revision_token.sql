alter table public.prototype_study_questions
  add column answer_revision uuid not null default gen_random_uuid();

create function public.refresh_study_question_answer_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.answer_revision := gen_random_uuid();

  return new;
end;
$$;

revoke execute on function public.refresh_study_question_answer_revision() from public, anon, authenticated;

create trigger refresh_study_question_answer_revision
  before update of answer, answer_support on public.prototype_study_questions
  for each row when (
    old.answer is distinct from new.answer
    or old.answer_support is distinct from new.answer_support
  )
  execute function public.refresh_study_question_answer_revision();
