alter table public.prototype_study_questions
  add constraint study_question_passage_locations check (
    not jsonb_path_exists(passages, 'lax $[*] ? (
      exists(@.location) && (
        @.location.type() != "object"
        || !exists(@.location.edition)
        || !exists(@.location.page)
        || @.location.edition.type() != "string"
        || (@.location.edition != "qul-1421h" && @.location.edition != "foundation-1441h")
        || @.location.page.type() != "number"
        || @.location.page % 1 != 0
        || @.location.page < 1 || @.location.page > 604
        || (exists(@.location.occurrence) && (
          @.location.occurrence.type() != "number"
          || @.location.occurrence % 1 != 0
          || @.location.occurrence < 1 || @.location.occurrence > 9007199254740991
          || @.start != @.end
        ))
      )
    )', '{}'::jsonb, true)
  );
