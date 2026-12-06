begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id) values
  ('40700000-0000-4000-8000-000000000001'),
  ('40700000-0000-4000-8000-000000000002');
insert into auth.sessions (id, user_id) values
  ('40700000-0000-4000-8000-000000000003', '40700000-0000-4000-8000-000000000001'),
  ('40700000-0000-4000-8000-000000000004', '40700000-0000-4000-8000-000000000002');

insert into account_deletion.intents (id, account_id, session_id, expires_at, verified_at, created_at) values
  ('40700000-0000-4000-8000-000000000005', '40700000-0000-4000-8000-000000000001',
    '40700000-0000-4000-8000-000000000003', now() + interval '5 minutes', now(), now()),
  ('40700000-0000-4000-8000-000000000006', '40700000-0000-4000-8000-000000000002',
    '40700000-0000-4000-8000-000000000004', now() + interval '5 minutes', now(), now()),
  ('40700000-0000-4000-8000-000000000007', '40700000-0000-4000-8000-000000000002',
    '40700000-0000-4000-8000-000000000004', now() - interval '5 minutes', null, now() - interval '16 minutes');

select is(public.claim_account_deletion(
  '40700000-0000-4000-8000-000000000005', '40700000-0000-4000-8000-000000000001',
  '40700000-0000-4000-8000-000000000003'
), 'claimed', 'A valid confirmation creates the single active claim');

set local role service_role;
select is(public.reconcile_account_deletion(
  '40700000-0000-4000-8000-000000000005', '40700000-0000-4000-8000-000000000001',
  '40700000-0000-4000-8000-000000000003', false
), 'pending', 'An ambiguous provider result keeps the claim while the account exists');
reset role;

select columns_are(
  'account_deletion', 'audit', array['id', 'claimed_at', 'updated_at', 'status'],
  'Audit contains generated identifiers, timestamps and status only'
);
select ok(
  not has_function_privilege('authenticated', 'public.reconcile_account_deletion(uuid,uuid,uuid,boolean)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.reconcile_account_deletion(uuid,uuid,uuid,boolean)', 'EXECUTE')
  and not has_table_privilege('authenticated', 'account_deletion.audit', 'SELECT'),
  'Browser roles cannot reconcile claims or read audit records'
);

create temp table deletion_test_audit as
select audit_id from account_deletion.intents where id = '40700000-0000-4000-8000-000000000005';
update account_deletion.audit set claimed_at = now() - interval '16 minutes'
where id = (select audit_id from deletion_test_audit);
update account_deletion.intents set expires_at = now() - interval '5 minutes'
where id = '40700000-0000-4000-8000-000000000005';
select account_deletion.maintain();

select is(
  (select status from account_deletion.audit where id = (select audit_id from deletion_test_audit)),
  'needs_review', 'Maintenance flags an unresolved claim after the review window'
);
select is(
  (select count(*) from account_deletion.intents where id = '40700000-0000-4000-8000-000000000007'),
  0::bigint, 'Maintenance removes expired unclaimed intents'
);
select is(public.claim_account_deletion(
  '40700000-0000-4000-8000-000000000005', '40700000-0000-4000-8000-000000000001',
  '40700000-0000-4000-8000-000000000003'
), 'pending', 'Maintenance preserves the expired active claim against replay');

delete from auth.users where id = '40700000-0000-4000-8000-000000000001';
select is(
  (select status from account_deletion.audit where id = (select audit_id from deletion_test_audit)),
  'deleted', 'A late hard delete finalizes the audit in the cascade transaction'
);
select is(public.reconcile_account_deletion(
  '40700000-0000-4000-8000-000000000005', '40700000-0000-4000-8000-000000000001',
  '40700000-0000-4000-8000-000000000003', false
), 'deleted', 'Reconciliation confirms deletion if the provider response was lost');

select is(public.claim_account_deletion(
  '40700000-0000-4000-8000-000000000006', '40700000-0000-4000-8000-000000000002',
  '40700000-0000-4000-8000-000000000004'
), 'claimed', 'The control account can independently claim its own verified intent');

truncate deletion_test_audit;
insert into deletion_test_audit
select audit_id from account_deletion.intents where id = '40700000-0000-4000-8000-000000000006';
select is(public.reconcile_account_deletion(
  '40700000-0000-4000-8000-000000000006', '40700000-0000-4000-8000-000000000002',
  '40700000-0000-4000-8000-000000000004', true
), 'invalid_intent', 'A definitive provider rejection invalidates the old proof');
select is(
  (select status from account_deletion.audit where id = (select audit_id from deletion_test_audit)),
  'rejected', 'A definitive rejection survives in the redacted audit'
);
select is(public.claim_account_deletion(
  '40700000-0000-4000-8000-000000000006', '40700000-0000-4000-8000-000000000002',
  '40700000-0000-4000-8000-000000000004'
), 'invalid_intent', 'Repeating the rejected confirmation cannot reissue the delete');
select ok(
  exists (select 1 from auth.users where id = '40700000-0000-4000-8000-000000000002')
    and not exists (select 1 from account_deletion.intents
      where account_id = '40700000-0000-4000-8000-000000000002' and claimed_at is not null),
  'The control account remains intact and can start with fresh verification'
);
select * from finish();
rollback;
