create table public.design_history__decisions (
  id uuid primary key,
  record_id text not null check (record_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(record_id) <= 120),
  question_id text not null check (question_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(question_id) <= 120),
  answer_id text not null check (answer_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(answer_id) <= 120),
  answer_label text not null check (length(btrim(answer_label)) between 1 and 240),
  rationale text not null check (length(rationale) <= 2000),
  evidence_revisions text[] not null check (
    array_ndims(evidence_revisions) = 1 and cardinality(evidence_revisions) between 1 and 20
    and array_to_string(evidence_revisions, ',', '!') ~ '^[0-9a-f]{40}(,[0-9a-f]{40})*$'
  ),
  decided_at timestamptz not null default clock_timestamp()
);

create index design_history_decisions_record_history
  on public.design_history__decisions (record_id, decided_at desc, id desc);

alter table public.design_history__decisions enable row level security;

revoke all on public.design_history__decisions from public, anon, authenticated;
grant select on public.design_history__decisions to anon, authenticated;
grant insert (id, record_id, question_id, answer_id, answer_label, rationale, evidence_revisions)
  on public.design_history__decisions to authenticated;

create policy design_history_decisions_public_read
  on public.design_history__decisions for select to anon, authenticated
  using (true);

create policy design_history_decisions_owner_publish
  on public.design_history__decisions for insert to authenticated
  with check ((select auth.jwt()) -> 'app_metadata' -> 'design_review_owner' = 'true'::jsonb);
