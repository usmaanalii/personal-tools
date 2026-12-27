create schema study_private;
revoke all on schema study_private from public, anon, authenticated;
grant usage on schema study_private to authenticated;

create function study_private.append_qaf_images(turn_id uuid, images jsonb)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  blocks jsonb;
  additions jsonb;
begin
  select coalesce(capture_details -> 'blocks', '[]'::jsonb)
    into strict blocks
    from public.prototype_study_questions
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

  update public.prototype_study_questions
    set capture_details = jsonb_set(capture_details, '{blocks}', blocks || additions)
    where user_id = auth.uid() and id = turn_id;

  return true;
end;
$$;

create function public.append_qaf_images(turn_id uuid, images jsonb)
returns boolean
language sql security invoker set search_path = ''
as $$
  select study_private.append_qaf_images(turn_id, images);
$$;

revoke all on function study_private.append_qaf_images(uuid, jsonb),
  public.append_qaf_images(uuid, jsonb) from public, anon, service_role;
grant execute on function study_private.append_qaf_images(uuid, jsonb),
  public.append_qaf_images(uuid, jsonb) to authenticated;
