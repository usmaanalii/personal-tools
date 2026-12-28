alter table public.prototype_study_questions
  rename to prototype_quran_questions_recall__questions;
alter table public.prototype_study_word_links
  rename to prototype_quran_questions_recall__word_links;
alter function public.append_qaf_images(uuid, jsonb)
  rename to prototype_quran_questions_recall__append_qaf_images;

create or replace function public.require_existing_study_question_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.prototype_quran_questions_recall__questions as parent
    where parent.user_id = new.user_id and parent.id = new.parent_id
  ) then
    raise foreign_key_violation using message = 'Follow-up parent is unavailable';
  end if;

  return new;
end;
$$;

create or replace function study_private.append_qaf_images(turn_id uuid, images jsonb)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  blocks jsonb;
  additions jsonb;
begin
  select coalesce(capture_details -> 'blocks', '[]'::jsonb)
    into strict blocks
    from public.prototype_quran_questions_recall__questions
    where user_id = auth.uid() and id = turn_id
      and capture_details ->> 'summary' like 'Qaf · %'
    for update;

  select jsonb_agg(image order by position) into additions
  from (
    select distinct on (image ->> 'attachment') image, position
    from jsonb_array_elements(images) with ordinality incoming(image, position)
    where image ->> 'kind' = 'image' and image ->> 'attachment' is not null
      and not exists (
        select from jsonb_array_elements(blocks) saved
        where saved ->> 'attachment' = image ->> 'attachment'
      )
    order by image ->> 'attachment', position
  ) missing;

  if additions is null then
    return false;
  end if;

  update public.prototype_quran_questions_recall__questions
    set capture_details = jsonb_set(capture_details, '{blocks}', blocks || additions)
    where user_id = auth.uid() and id = turn_id;

  return true;
end;
$$;

notify pgrst, 'reload schema';
