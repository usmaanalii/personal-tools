alter table public.prototype_study_questions
  add column passages jsonb not null default '[]'::jsonb;

grant insert (passages) on public.prototype_study_questions to authenticated;

alter table public.prototype_study_questions
  add constraint study_question_passages check (
    jsonb_typeof(passages) = 'array'
    and not jsonb_path_exists(passages, 'strict $[*] ? (
      @.type() != "object"
      || !exists(@.surah) || !exists(@.start) || !exists(@.end)
      || @.surah.type() != "number" || @.start.type() != "number" || @.end.type() != "number"
      || @.surah % 1 != 0 || @.start % 1 != 0 || @.end % 1 != 0
      || @.surah < 1 || @.surah > 114
      || @.start < 1 || @.end > 286 || @.start > @.end
    )', '{}'::jsonb, true)
  );

alter table public.prototype_study_questions
  drop constraint study_question_location,
  add constraint study_question_location check (
    num_nonnulls(edition, page, surah, aayah, word) = 0
    or (
      num_nonnulls(edition, page, surah, aayah) = 4
      and edition in ('qul-1421h', 'foundation-1441h')
      and page between 1 and 604
      and surah between 1 and 114
      and aayah between 1 and 286
      and (word is null or word ~ ('^' || surah || ':' || aayah || ':[1-9][0-9]*$'))
    )
  );
