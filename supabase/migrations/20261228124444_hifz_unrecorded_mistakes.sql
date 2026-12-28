alter table public.prototype_hifz_completions
  alter column mistakes drop not null,
  alter column mistakes drop default;
