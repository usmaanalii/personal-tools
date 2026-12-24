alter table public.prototype_study_questions
  add column archived_answers jsonb not null default '[]';

grant insert (archived_answers) on public.prototype_study_questions to authenticated;

create function public.archive_study_question_answer()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.archived_answers := jsonb_build_array(jsonb_build_object(
    'answer', old.answer,
    'superseded_at', clock_timestamp()
  )) || old.archived_answers;

  return new;
end;
$$;

revoke execute on function public.archive_study_question_answer() from public, anon, authenticated;

create trigger archive_study_question_answer
  before update of answer on public.prototype_study_questions
  for each row
  when (old.answer is not null and old.answer is distinct from new.answer)
  execute function public.archive_study_question_answer();

create function public.validate_study_question_answer_history()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if jsonb_typeof(new.archived_answers) is distinct from 'array' then
    raise check_violation using message = 'Expected a list of superseded answers';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(new.archived_answers) as revision(value)
    where jsonb_typeof(value -> 'answer') is distinct from 'string'
      or char_length(value ->> 'answer') > 16000
      or jsonb_typeof(value -> 'superseded_at') is distinct from 'string'
      or value ->> 'superseded_at' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]([.][0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$'
      or not pg_input_is_valid(value ->> 'superseded_at', 'timestamp with time zone')
  ) then
    raise check_violation using message = 'Invalid superseded answer';
  end if;

  return new;
end;
$$;

revoke execute on function public.validate_study_question_answer_history() from public, anon, authenticated;

create trigger validate_study_question_answer_history
  before insert on public.prototype_study_questions
  for each row execute function public.validate_study_question_answer_history();
