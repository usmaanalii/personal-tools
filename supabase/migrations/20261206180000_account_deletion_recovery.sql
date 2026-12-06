create table account_deletion.audit (
  id bigint generated always as identity primary key,
  claimed_at timestamptz not null,
  updated_at timestamptz not null,
  status text not null check (status in ('pending', 'needs_review', 'deleted', 'rejected'))
);

create index account_deletion_pending_audit on account_deletion.audit (claimed_at)
where status = 'pending';

alter table account_deletion.audit enable row level security;
revoke all on account_deletion.audit from public, anon, authenticated, service_role;

alter table account_deletion.intents
  add column audit_id bigint references account_deletion.audit(id);

create index account_deletion_unclaimed_expiry on account_deletion.intents (expires_at)
where claimed_at is null;

create function account_deletion.record_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.claimed_at is not null and new.audit_id is null then
    insert into account_deletion.audit (claimed_at, updated_at, status)
    values (new.claimed_at, statement_timestamp(), 'pending')
    returning id into new.audit_id;
  end if;
  return new;
end;
$$;

create trigger record_account_deletion_claim
before insert or update of claimed_at on account_deletion.intents
for each row execute function account_deletion.record_claim();

-- Backfill ambiguous claims created before recovery was installed.
update account_deletion.intents set claimed_at = claimed_at
where claimed_at is not null;

create function account_deletion.record_hard_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.audit_id is not null and not exists (
    select 1 from auth.users where id = old.account_id
  ) then
    update account_deletion.audit
    set status = 'deleted', updated_at = statement_timestamp()
    where id = old.audit_id;
  end if;
  return null;
end;
$$;

create trigger record_account_deletion_cascade
after delete on account_deletion.intents
for each row when (old.claimed_at is not null)
execute function account_deletion.record_hard_delete();

create function public.reconcile_account_deletion(
  intent uuid, account uuid, session uuid, provider_rejected boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  audit_entry bigint;
begin
  perform 1 from auth.users as owner where owner.id = account for no key update;
  if not found then
    return 'deleted';
  end if;

  select deletion.audit_id into audit_entry
  from account_deletion.intents as deletion
  where deletion.id = intent and deletion.account_id = account
    and deletion.session_id = session and deletion.claimed_at is not null
  for update;
  if not found then
    return 'invalid_intent';
  end if;

  if not provider_rejected then
    return 'pending';
  end if;

  update account_deletion.intents as deletion
  set claimed_at = null, audit_id = null, verifier = null, verified_at = null,
      expires_at = statement_timestamp()
  where deletion.id = intent;

  update account_deletion.audit
  set status = 'rejected', updated_at = statement_timestamp()
  where id = audit_entry;
  return 'invalid_intent';
end;
$$;

create function account_deletion.maintain()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from account_deletion.intents as deletion
  where deletion.claimed_at is null
    and deletion.expires_at <= statement_timestamp()
    and deletion.created_at <= statement_timestamp() - interval '1 minute';

  update account_deletion.audit
  set status = 'needs_review', updated_at = statement_timestamp()
  where status = 'pending'
    and claimed_at <= statement_timestamp() - interval '15 minutes';
end;
$$;

revoke all on function account_deletion.record_claim() from public, anon, authenticated, service_role;
revoke all on function account_deletion.record_hard_delete() from public, anon, authenticated, service_role;
revoke all on function account_deletion.maintain() from public, anon, authenticated, service_role;
revoke all on function public.reconcile_account_deletion(uuid, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.reconcile_account_deletion(uuid, uuid, uuid, boolean) to service_role;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
  'account-deletion-maintenance',
  '*/5 * * * *',
  'select account_deletion.maintain()'
);
