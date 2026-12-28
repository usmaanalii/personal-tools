# Account deletion and privacy

Configure deletion for Prototype and Next.js, verify the email flow and reconcile uncertain outcomes. Apply migrations before deploying the function. Test both apps with disposable accounts before enabling production controls.

## Configure callbacks

[Account deletion v1](../architecture/edge-function-contracts.md#account-deletion-v1) binds the intent to the initiating session. Each account can request one link per minute. An unclaimed intent expires after ten minutes or when a new link replaces it. Each account can have only one active claim. Keep the service role in the Edge Function. Only the final confirmation can hard-delete an account.

Set the callback for each enabled app in the Edge Function environment. The client sends the app identifier to `POST /functions/v1/account-deletion/v1/intents`.

| App       | v1 identifier | Edge Function setting                 | Return path                                           |
| --------- | ------------- | ------------------------------------- | ----------------------------------------------------- |
| Prototype | `prototype`   | `ACCOUNT_DELETION_PROTOTYPE_CALLBACK` | `/personal-tools/quran-translation-grammar/` on Pages |
| Next.js   | `next`        | `ACCOUNT_DELETION_NEXT_CALLBACK`      | `/auth/account-deletion/callback` on the app origin   |

Use absolute URLs. The [v1 migration](https://github.com/usmaanalii/personal-tools/issues/200#issuecomment-7960492690) moved both clients before the [old endpoint was retired](https://github.com/usmaanalii/personal-tools/issues/203#issuecomment-7972425783). Sending `playground` to v1 returns 400 for an authenticated request.

Existing installations can keep `ACCOUNT_DELETION_PLAYGROUND_CALLBACK` while upgrading. If the Prototype setting is missing or empty, the function reads the old setting. A nonempty Prototype value controls both the verification link and the sole allowed browser origin. Keep both settings identical while older releases can still serve traffic or roll back.

Before removing the fallback, migrate every environment and verify the deployed version, allowed and rejected origins, and email return in each environment. Use the [isolated callback checks](https://github.com/usmaanalii/personal-tools/issues/113) with a controlled mailbox. Open the link in the initiating session, stop at confirmation and cancel. Record the revisions and results on [#174](https://github.com/usmaanalii/personal-tools/issues/174). Retire the old setting only once no supported rollback needs it.

The function adds a `deletion_intent` query parameter to the callback URL. For a callback outside the Supabase Auth Site URL origin, add an allowlist pattern with the exact origin and path followed by `[?]deletion_intent=????????-????-????-????-????????????`. The bracketed question mark matches the literal query delimiter. The remaining question marks match the intent UUID's character positions. Keep the ordinary sign-in callbacks as exact URLs.

Check the pattern against [Supabase Auth redirect matching](https://github.com/supabase/auth/blob/master/internal/utilities/request.go). The configured Prototype callback supplies the allowed browser origin. Next.js sends account commands from its server and uses `/auth/account-deletion/callback` on its configured origin. Supabase provides the URL, anon key and service-role key to the function runtime.

Route deletion links to the verifier before ordinary sign-in. Send the proof code and intent with the initiating session. After verification, preserve that session and display the confirmation. Verify both callbacks, allowed and rejected Prototype preflights, cancellation, pending handling where reproducible and an empty 204 after deletion. Record client revisions, function version and results on the owning issue.

The [production configuration workflow](../../.github/workflows/account-deletion-production.yml) checks the function before setting the Next.js production flag. Check its triggers before changing the workflow or script.

## Verification email copy

The shared templates in `supabase/templates/` serve email sign-in and
account-deletion verification in both apps. In the hosted project's **Authentication → Emails →
Magic Link** editor, use the [subject template](../../supabase/templates/magic-link-subject.txt)
and the [message template](../../supabase/templates/magic-link.html) together. The templates
select deletion wording for the two production deletion callbacks and preserve
the sign-in wording for ordinary authentication requests. Both branches keep
the provider's `{{ .ConfirmationURL }}` so the existing PKCE flow is preserved.

Check one ordinary sign-in email and a deletion verification email from each
app after changing the template. The deletion link opens identity verification
and leaves the account active until the user confirms in the app. Template
changes are managed in Supabase Auth and take effect separately from app and
Edge Function releases. New Free projects using Supabase's default mailer
require custom SMTP to edit the templates. [Supabase mailer restriction](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier)

## Recovery and audit

- **Pending.** If a delete fails or times out, the service checks whether the account still exists. If the account is still present after an ambiguous result, the request returns `202` and the claim stays active. Repeated confirmations do not resend the delete.
- **Deleted.** A hard delete and the cascade to its claimed intent update the audit in the same database transaction. A lost provider response can therefore resolve as deleted when the account is gone, even if the change committed after the original request ended.
- **Rejected.** An explicit provider authentication or authorization rejection (HTTP 401 or 403) invalidates the claimed proof and releases the claim. After correcting the provider configuration, the user can request a new link and confirm again.
- **Needs review.** The maintenance job marks unresolved claims older than 15 minutes and preserves the claim. Review the provider and database evidence in the approved project. Until the provider outcome is established, leave the claim in place. The job runs every five minutes through `pg_cron` and also removes expired unclaimed intents after the resend window.

The private `account_deletion.audit` table stores a generated row ID, status and
timestamps. It retains no account identifiers, intent IDs, email addresses,
verification URLs, tokens or provider response bodies. Browser roles cannot
read the table or call the reconciliation RPC. Supabase Auth maintains separate
provider audit logs. Before enabling deletion on a hosted project, verify the
provider's audit destinations and redaction with disposable accounts. Supabase
Auth's hard-delete handler can include email and phone fields in its own audit
event. [Supabase Auth handler](https://github.com/supabase/auth/blob/master/internal/api/admin.go)

To test account deletion locally, run both apps against an isolated Supabase
stack and collect verification emails in Mailpit. Use separate disposable
accounts for cancellation and confirmation. Open each verification link in
the browser session that requested it because deletion proof is bound to that
session.

Run the HTTP tests with `pnpm --filter edge-functions test account-deletion/tests`.
Run `supabase test db` against a local Supabase stack after applying the
account-deletion migrations. The database tests cover intent ownership, proof
expiry and replay, browser-role grants, sequential claims, recovery and audit.
They roll back their fixtures. If the local Supabase stack cannot start, run the
SQL checks on isolated PostgreSQL with pgTAP and pg_cron. Apply the repository
migrations in order and use disposable Auth table and role fixtures. Report that
scope with the results, and verify live Supabase Auth, Edge Functions and
scheduled job execution separately when needed.

Deploy the migrations before the Edge Function, then enable deletion only on
the controlled [Prototype](../../apps/prototype/README.md#account-deletion)
and [Next.js](../../apps/next-vercel-supabase-app/README.md#account-deletion)
builds for [verification](https://github.com/usmaanalii/personal-tools/issues/113).
For rollback, disable the app flags and remove the affected callback setting
from the Edge Function. Keep the recovery migration and its job in place while
any outstanding claims need reconciliation.

## Prototype privacy operations

Keep the published Privacy Policy aligned with actual operations. The
Prototype operator owns privacy enquiries, deletion requests and the
production credentials. [Quran Foundation developer privacy requirements](https://api-docs.quran.foundation/legal/developer-privacy/)

**Backups.** Verify the current plan and backup schedule with the operator.
The last reported setup used Supabase Free with no automatic or manual
production backups. Expire any backup containing
deleted account data within 90 days and verify that a recovery does not restore
deleted accounts to service. Hard-delete live account data within 30 days of a
verified request. [Supabase Free backups](https://supabase.com/kb/faqs/platform/free-plan-backups)

**Credential rotation.** Rotate the production Quran Foundation
client secret and dedicated Mushaf Supabase key every 90 days and replace a
suspected exposed credential promptly. Confirm which services use the
production Quran Foundation client before rotating it in Developer Console.
Update the GitHub refresh environment and any Supabase Quran function using
the same client. Redeploy the affected functions as needed and verify chapter
reading, search and a production Mushaf refresh.

Create a replacement Supabase secret key before retiring the previous key.
Update `MUSHAF_SUPABASE_SECRET_KEY` in GitHub and prepare the separate Mushaf
read function to use the replacement key name in `SUPABASE_SECRET_KEYS`.
Verify the refresh worker and the hosted page endpoint before revoking the
previous key. Record the rotation date and the test results without values.
[Quran Foundation client setup](https://api-docs.quran.foundation/docs/tutorials/oidc/client-setup/) · [Supabase key rotation](https://supabase.com/docs/guides/security/rotate-leaked-api-keys)

**Reported underage accounts.** Use the published privacy contact to
receive reports. Confirm the relevant account and age status with the minimum
information needed. If the account is confirmed to belong to a child under
13, use Supabase Authentication to block further sign-in and hard-delete the
account and associated Prototype records. Verify removal. A temporary ban
alone does not revoke existing sessions. Keep the case out of Git and public
logs. This procedure responds to reports. Prototype does not ask for dates
of birth. [Supabase user management](https://supabase.com/docs/guides/auth/managing-user-data)
