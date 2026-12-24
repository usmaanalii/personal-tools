alter table public.prototype_study_questions
  add column parent_id uuid,
  add constraint study_question_parent
    foreign key (user_id, parent_id)
    references public.prototype_study_questions (user_id, id) on delete set null (parent_id);

create index prototype_study_questions_parent
  on public.prototype_study_questions (user_id, parent_id)
  where parent_id is not null;

grant insert (parent_id) on public.prototype_study_questions to authenticated;

create function public.require_existing_study_question_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.prototype_study_questions as parent
    where parent.user_id = new.user_id and parent.id = new.parent_id
  ) then
    raise foreign_key_violation using message = 'Follow-up parent is unavailable';
  end if;

  return new;
end;
$$;

revoke execute on function public.require_existing_study_question_parent() from public, anon, authenticated;

create trigger require_existing_study_question_parent
  before insert on public.prototype_study_questions
  for each row execute function public.require_existing_study_question_parent();
