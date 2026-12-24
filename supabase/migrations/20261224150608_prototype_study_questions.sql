create table public.prototype_study_questions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  question text not null check (char_length(btrim(question)) between 1 and 280),
  answer text check (char_length(answer) <= 16000),
  edition text,
  page integer,
  surah integer,
  aayah integer,
  word text,
  image_data text,
  image_description text,
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id),
  constraint study_question_location check (
    (num_nonnulls(edition, page, surah, aayah, word) = 0)
    or (
      num_nonnulls(edition, page, surah, aayah) = 4
      and edition = 'qul-1421h'
      and page between 1 and 604
      and surah between 1 and 114
      and aayah between 1 and 286
      and (word is null or word ~ ('^' || surah || ':' || aayah || ':[1-9][0-9]*$'))
    )
  ),
  constraint study_question_image check (
    (image_data is null and image_description is null)
    or (
      image_data is not null
      and image_description is not null
      and char_length(btrim(image_description)) between 1 and 280
      and char_length(image_data) <= 349554
      and image_data ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'
    )
  )
);

create index prototype_study_questions_library
  on public.prototype_study_questions (user_id, created_at desc, id);

alter table public.prototype_study_questions enable row level security;
revoke all on public.prototype_study_questions from public, anon, authenticated;
grant select on public.prototype_study_questions to authenticated;
grant insert (user_id, id, question, answer, edition, page, surah, aayah, word, image_data, image_description)
  on public.prototype_study_questions to authenticated;

create policy study_questions_owner_read on public.prototype_study_questions
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy study_questions_owner_create on public.prototype_study_questions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

alter table public.prototype_study_questions
  add column display_title text check (char_length(btrim(display_title)) between 1 and 280);
grant update (display_title, answer) on public.prototype_study_questions to authenticated;
grant insert (display_title) on public.prototype_study_questions to authenticated;

create policy study_questions_owner_edit on public.prototype_study_questions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.prototype_study_questions
  add column favourite boolean not null default false,
  add column personal_note text check (char_length(personal_note) <= 16000),
  add column topics text[] not null default '{}' check (
    coalesce(array_ndims(topics), 1) = 1
    and cardinality(topics) <= 10
    and array_position(topics, null) is null
    and array_position(topics, '') is null
    and topics = (topics::varchar(80)[])::text[]
  );

grant insert (favourite, personal_note, topics), update (favourite, personal_note, topics), delete
  on public.prototype_study_questions to authenticated;

create policy study_questions_owner_remove on public.prototype_study_questions
  for delete to authenticated
  using ((select auth.uid()) = user_id);
