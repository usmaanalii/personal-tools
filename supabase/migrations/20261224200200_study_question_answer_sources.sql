alter table public.prototype_study_questions
  add column answer_support jsonb;

grant insert (answer_support), update (answer_support)
  on public.prototype_study_questions to authenticated;

create function public.reset_study_question_source_checks()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.answer_support := jsonb_set(new.answer_support, '{sources}', (
    select coalesce(jsonb_agg(jsonb_set(source, '{checked}', 'false') order by position), '[]')
    from jsonb_array_elements(new.answer_support -> 'sources') with ordinality as items(source, position)
  ));

  return new;
end;
$$;

revoke execute on function public.reset_study_question_source_checks() from public, anon, authenticated;

create trigger reset_study_question_source_checks
  before update of answer, answer_support on public.prototype_study_questions
  for each row when (
    new.answer_support is not null and (
      old.answer is distinct from new.answer
      or (old.answer_support ->> 'quotation') is distinct from (new.answer_support ->> 'quotation')
    )
  )
  execute function public.reset_study_question_source_checks();

create extension if not exists pg_jsonschema with schema extensions;

alter table public.prototype_study_questions
  add constraint study_question_answer_support check (
    answer_support is null or extensions.jsonb_matches_schema(
      $schema$
      {
        "type": "object",
        "required": ["quotation", "memory_cue", "sources"],
        "properties": {
          "quotation": { "type": "string", "maxLength": 16000 },
          "memory_cue": { "type": "string", "maxLength": 16000 },
          "sources": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["id", "kind"],
              "properties": {
                "id": { "type": "string", "format": "uuid" },
                "checked": { "type": "boolean" },
                "book": { "type": "string", "minLength": 1, "maxLength": 280 },
                "author": { "type": "string", "minLength": 1, "maxLength": 280 },
                "locator": { "type": "string", "minLength": 1, "maxLength": 280 },
                "url": {
                  "type": "string",
                  "maxLength": 2048,
                  "format": "uri",
                  "pattern": "^https?://[^\\s/@?#\\\\]+([/?#]|$)"
                }
              },
              "oneOf": [
                { "properties": { "kind": { "const": "book" } }, "required": ["book", "author", "locator"] },
                { "properties": { "kind": { "const": "web" } }, "required": ["url"] }
              ]
            }
          }
        }
      }
      $schema$::json,
      answer_support
    )
  );
