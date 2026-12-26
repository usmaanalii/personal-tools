alter table public.prototype_study_questions
  drop constraint study_question_location,
  add constraint study_question_location check (
    num_nonnulls(edition, page, surah, aayah, word) = 0
    or (
      num_nonnulls(edition, page, surah, aayah) = 4
      and edition in ('qul-1421h', 'qul-1405h', 'foundation-1441h')
      and page between 1 and 604
      and surah between 1 and 114
      and aayah between 1 and 286
      and (word is null or word ~ ('^' || surah || ':' || aayah || ':[1-9][0-9]*$'))
    )
  );
alter table public.prototype_study_questions
  drop constraint study_question_passage_locations,
  add constraint study_question_passage_locations check (
    not jsonb_path_exists(passages, 'lax $[*] ? (
      exists(@.location) && (
        @.location.type() != "object"
        || !exists(@.location.edition)
        || !exists(@.location.page)
        || @.location.edition.type() != "string"
        || (@.location.edition != "qul-1421h" && @.location.edition != "qul-1405h" && @.location.edition != "foundation-1441h")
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
