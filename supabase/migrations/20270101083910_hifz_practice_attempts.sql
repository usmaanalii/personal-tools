-- Existing and manually logged repetitions have no word assessment.
alter table public.prototype_hifz__repeats
  add column attempt_id uuid not null default gen_random_uuid(),
  add column marks jsonb check (jsonb_typeof(marks) = 'array'),
  drop constraint prototype_hifz__repeats_pkey,
  add primary key (user_id, edition, page, first_aayah, last_aayah, start_date,
                   recited_date, from_aayah, to_aayah, attempt_id);
