alter table public.prototype_study_questions
  add column capture_details jsonb,
  add constraint study_question_capture_details check (
    capture_details is null or extensions.jsonb_matches_schema(
      '{
        "type": "object",
        "required": ["summary", "qaf_works"],
        "properties": {
          "summary": { "type": "string", "maxLength": 16000 },
          "qaf_works": {
            "type": "array",
            "items": { "type": "string", "minLength": 1, "maxLength": 280 }
          }
        }
      }',
      capture_details
    )
  );

grant insert (capture_details) on public.prototype_study_questions to authenticated;
