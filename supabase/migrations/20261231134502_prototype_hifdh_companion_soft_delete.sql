-- Keep the original session, timing and marks intact for Undo and later restore.
-- The existing account policies cover this column. No DELETE grant is needed.
alter table public.prototype_hifdh_companion__sessions
  add column deleted_at timestamptz;
