# Edge Functions

This workspace owns the `quran-reader`, `quran-com-mushaf`, `prototype-quran-vocabulary-learning` and `account-deletion` Edge Functions and their API contract tests. Install dependencies from the repository root with `pnpm install`.

See the [Edge Function architecture and contracts](../../docs/architecture/edge-function-contracts.md) for capability ownership, versioned API contracts and migration evidence.

## OpenAPI catalogue

Generate either OpenAPI 3.1 document from the repository root with Node 24 after installing dependencies. Generation uses local schema and route metadata. It runs without Supabase, credentials or provider access.

```sh
mkdir -p dist/openapi-local
pnpm --silent api:spec full > dist/openapi-local/full.openapi.json
pnpm --silent api:spec public-candidate > dist/openapi-local/public-candidate.openapi.json
```

Keep the full document local. The public reference contains the seven Quran Reader v3 reads and numbered Quran.com Mushaf pages approved in [#203](https://github.com/usmaanalii/personal-tools/issues/203). These reads require an approved browser origin. The Reader chapter catalogue also accepts server GET requests without an `Origin` header.

| Function                              | Operations under `/functions/v1/<function>`                                                                                                                                                                       | Access and ownership                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `quran-reader`                        | `GET /v3/chapters`, `/v3/chapters/{chapter}/verses`, `/v3/chapters/{chapter}/verses/{verse}/words/{position}`, `/v3/search`, `/v3/coverage`, `/v3/dictionaries/lane/entries`, `/v3/dictionaries/mufradat/entries` | Shared, public catalogue                                                             |
| `quran-com-mushaf`                    | `GET /pages/{page}`                                                                                                                                                                                               | Shared, public catalogue                                                             |
| `account-deletion`                    | `POST /v1/intents` and `POST /v1/intents/{id}/verify`, `/cancel`, `/confirm`                                                                                                                                      | Shared, full catalogue only. Gateway JWT verification and an active account session. |
| `prototype-quran-vocabulary-learning` | `GET /v1/me/learned-words`, `POST /v1/me/learned-words/status`, and learn, remove and undo operations under `/v1/me/learned-words/{occurrence}`                                                                   | Prototype-owned, full catalogue only. The handler verifies a non-anonymous session.  |

The release discovers these four functions from [Supabase config](../config.toml) and their entry points. Documented manual recovery deploys the same function slugs. The disabled `quran` and `quran-mushaf` slugs and the historical `hello` function are retired. The vocabulary identity preview is a localhost tool. Mushaf refresh and publication jobs, internal database calls and browser CORS preflight are outside the catalogue of application operations.

The catalogue uses the shared Zod schemas and the signed-in handlers' request schemas. Operation descriptions record rules that JSON Schema cannot express, such as tied continuation values or cross-field conditions. See [#202](https://github.com/usmaanalii/personal-tools/issues/202) for the retired Reader and Mushaf paths and their replacements.

### Export a prototype contract

Pass the OpenAPI `operationId` values after `--only`. For example, a chapter picker needs one read. A reader that marks learned words needs a verse page and a signed-in status lookup.

```sh
pnpm --silent api:spec public-candidate --only listQuranChapterCatalogue
pnpm --silent api:spec full --only getQuranVersePage listVocabularyOccurrenceStatuses
```

The generator writes one OpenAPI document to stdout. Each operation keeps its parameters, response schemas and access rules. Unknown IDs and signed-in IDs outside `full` stop generation before any JSON is written. Keep selected documents local. The Pages build always publishes the complete approved subset.

For the combined example, request `include=words`. Derive each occurrence from chapter, verse and position. Send at most 200 occurrences per status request within the 4,096-byte body limit. Skip the call for guests or pages without words. If Learning fails, keep the verses readable and show that status is unavailable.

### Reuse a Reader or Learning operation

On the server, [createReaderHandler](quran-reader/reader-http.ts) takes an origin list and just the reads a prototype needs. For example, `createReaderHandler({ origins, lane: { page } })` serves Lane without credentials, coverage or an index. See [Reader composition](quran-reader/README.md#compose-reader-sources) for the combined setup.

For a single word, [word composition](quran-reader/word-composition.ts) accepts a word reader and optional morphology and dictionary readers. Each dictionary supplies only its [page operation](quran-reader/dictionary-pages.ts). The HTTP handler wires the same sources into standalone reads. A word reader has no dependency on dictionary coverage indexes.

For personal learning, the [endpoint](prototype-quran-vocabulary-learning/endpoint.ts) verifies the session before it binds the account to [storage](prototype-quran-vocabulary-learning/storage.ts). Reads use the caller’s credentials. Only learn, remove and undo use the service role for writes. The [learning operations](prototype-quran-vocabulary-learning/learning.ts) take occurrences and removal receipts. Keep bearer tokens and database column names in the adapters.

Learning gives authentication, storage reads and translation lookup one eight-second budget per request. A shared vocabulary index load has its own eight-second budget. A caller can stop waiting without cancelling another caller’s load. Cancellation before a write prevents dispatch. Once storage has received the request, wait for the receipt and reconcile an uncertain result before retrying.

Use a simple GET from an allowed browser origin for numbered Quran.com Mushaf pages. Extra request headers can trigger an OPTIONS preflight, which the handler rejects with `405` and `Allow: GET` on a valid page. The database read stops on disconnect or after eight seconds. Among Reader v3 operations, only the chapter catalogue accepts a server GET without an Origin header.

### Change an operation

Update the route declarations used by the handler and the matching operation in `scripts/api-docs/`. Reuse the handler's request and response schemas. Remove the catalogue entry when removing a route, and keep a deprecated entry while its compatibility route still serves requests. Changes to the public subset require owner approval.

Regenerate the reference with the commands above. Run `pnpm test:api-docs` (Node 24, Python 3.11 or later, and the frozen viewer install below) and `pnpm test:functions`. The first checks the OpenAPI structure and routes against the active deployment configuration. For each added or changed operation, use a representative handler test to check the status, response body and relevant headers against the generated OpenAPI document. Include a no-body response or an alternate outcome when callers depend on that distinction. Hosted gateway behavior is verified separately.

The downloadable OpenAPI 3.1 JSON can be used with another viewer. Scalar is installed separately from the generator, and Redocly validates the document in the test suite.

### Preview the API reference

Keep Scalar in the standalone `scripts/api-docs` package so viewer updates leave the application lockfile unchanged. Install the viewer with its frozen lockfile.

```sh
pnpm --dir scripts/api-docs --ignore-workspace install --frozen-lockfile --ignore-scripts
```

Run one of the following commands to generate and serve the selected reference. Open the loopback URL printed by the command. Use the viewer's download link to open the original OpenAPI JSON.

```sh
pnpm api:preview full
pnpm api:preview public-candidate
```

The preview uses the production Pages base path and serves the local Scalar bundle and JSON without a backend. Run `pnpm api:build public-candidate` to generate static files without starting a server, or `pnpm test:api-docs` to check generation and the loopback preview. Each scope builds into its own directory under `dist/openapi-local`.

### Build the Pages reference

After installing the viewer, run `pnpm build:pages` and `pnpm test:pages` to build and verify the combined site locally. To regenerate just the public reference in an existing build, run `pnpm api:build pages "$(git rev-parse HEAD)"`. Use a clean checkout when verifying a source revision.

The Pages workflow builds the approved reference under `apps/prototype/dist/api-docs/`, records the source revision in the OpenAPI description, and checks the assembled artifact before upload. The viewer offers the OpenAPI JSON for download and disables live API requests. The existing Pages release workflow publishes and smoke-tests the site. [Release procedure](../../.github/workflows/README.md#combined-pages-artifact-and-storybook)

## Tests

```sh
pnpm test:functions
pnpm --filter edge-functions test:coverage
pnpm --filter edge-functions check:deno # requires Deno 2.9.6
```

Vitest runs in Node with real Web Request/Response objects. Quran Foundation OAuth/content responses are intercepted by MSW at the HTTP boundary; application handlers remain real. Unexpected outbound requests fail the suite. No hosted credentials or running Supabase project are required.

```text
quran-reader/reader-http.ts        # shared HTTP policy and optional reads
quran-reader/handler.ts            # Quran Foundation setup for the deployed Reader
quran-reader/index.ts              # Deno environment and server registration
quran-reader/tests/                 # reader HTTP contracts, provider behaviour and bundled data
quran-com-mushaf/tests/             # layout, Content Sync, publication and reads
tests/setup.ts                     # shared MSW lifecycle and fake-timer reset
tests/server.ts                    # shared MSW server
```

Coverage includes the Quran reader handler, Quran environment parsing, provider validation, bundled-file readers and the account-deletion handler and provider adapters. It excludes Deno entry points and does not verify platform authentication, deployed CORS or configured secrets. App deployment smoke tests exercise deployed assets and live service responses.

The shared CI integration job selects these tests independently of the
frontend suites. `pnpm test:all` includes this workspace. The function entry
points and their release assets define the deployment import graphs.

### Database tests

Run `supabase db start` from the repository root with Supabase CLI 3.0.0 and
Docker. The local database applies the files in
[`supabase/migrations`](../migrations) in timestamp order. Run
`supabase test db` to discover both capability groups under
[`supabase/tests/database`](../tests/database). Supabase mounts its native
`supabase/tests` root for that command. A suite outside that root requires its
own path argument, so keep feature grouping under the native root. See
[database verification](../../.github/workflows/README.md#database-verification)
for the affected CI and manual paths.

The Mushaf edition suite reconnects as the local API's `authenticator` role,
which preloads `safeupdate`. It runs the assertions as `service_role` and
checks that the session rejects an UPDATE without a WHERE clause.

- [Account deletion tests](../tests/database/account-deletion) cover the
  [intent](../migrations/20261116232437_account_deletion_intents.sql),
  [proof](../migrations/20261116234357_account_deletion_email_proof.sql) and
  [recovery](../migrations/20261206180000_account_deletion_recovery.sql)
  migrations.
- [Quran.com Mushaf tests](../tests/database/quran-com-mushaf) cover the
  [page-one](../migrations/20261207203900_quran_mushaf_page_one.sql),
  [edition](../migrations/20261209171451_quran_mushaf_edition.sql) and
  [safe publication](../migrations/20261210233958_quran_mushaf_safe_publication.sql)
  migrations.

## Development and deployment

The deployed `quran-reader` needs server-only Quran Foundation credentials for chapters, verse pages, words and search. Bundled dictionary and coverage reads can run independently. See [Quran setup and deployment](quran-reader/README.md) for allowed origins and configuration. Never put provider credentials in frontend configuration or test fixtures.

### Quran.com Mushaf page 1 refresh

The Mushaf read endpoint and scheduled refresh use the import map and lockfile
in `quran-com-mushaf/`. Both Edge Functions use the Quran Foundation
token-response and browser-origin configuration parsers in
`_shared/quran-foundation/`.

The server-side `quran-com-mushaf/refresh.ts` module builds the page-1 projection
and its checkpoint together. It uses Quran Foundation Content Sync with the
production `content.quran.read` and `content.sync.read` scopes. QCF V2 layout
comes from Mushaf 1, QPC Hafs Arabic from Mushaf 5, and canonical word
references from Quran Core 1. [Source and provenance](https://github.com/usmaanalii/personal-tools/issues/115#issuecomment-7494823203)

For a bootstrap, call `refreshPageOne(credentials, null)`. On later runs pass
the previous result as the second argument. Save the result on the server
only after a successful call. Store the projection and checkpoint together.
A null page means a required resource was unpublished. Do not serve the
previous projection in that case.

The private refresh worker runs in GitHub Actions daily at 04:37 UTC and
supports a manual run from `main` for bootstrap or recovery. A successful job
writes the page and sync checkpoint together in a single Supabase row. The
revision check rejects a write if another run has already updated the row.
Postgres records the time of the last completed sync, including unchanged polls.
Provider withdrawal replaces the saved page with a withdrawal record. A failed
poll leaves the preceding revision available for retry.

For hosted setup, apply the pending page-1 store migration to the approved
Supabase project. Configure the `quran-mushaf-sync-production` GitHub environment
for `main` with the `SUPABASE_PROJECT_REF` variable and the
`MUSHAF_SUPABASE_SECRET_KEY`, `QF_PRODUCTION_CLIENT_ID` and
`QF_PRODUCTION_CLIENT_SECRET` secrets. Use a dedicated Supabase server secret for
the worker. The browser roles have no grants on the store. The worker's success
and failure messages omit content, credentials and checkpoints.

Run the workflow manually to bootstrap, then verify a scheduled run and check
the database's last successful sync time. To verify recovery, run the workflow
on `main` with the `recovery_drill` input enabled. The first attempt blocks the
Content Sync host for that process and must fail without changing the stored
revision or sync time. The normal retry must advance both. Check that the
hosted page still loads and record the run. Prove an applied change using an
available provider update or a labelled controlled mutation. GitHub can disable
schedules on inactive public repositories, so workflow silence is insufficient
evidence of freshness.
Disable the workflow to pause it and manually refresh to recover after correcting
the cause.

The Prototype reads numbered pages from `/functions/v1/quran-com-mushaf/pages/<number>`.
The Edge Function reads the `quran_mushaf_sync` key from Supabase's server-side
`SUPABASE_SECRET_KEYS`. It serves the page projection without the sync
checkpoint and returns 503 for missing, withdrawn or invalid publications and
publications seven days past their last successful sync. Responses disable
caching. The function allows the Prototype browser origin by default. Set
`MUSHAF_READ_ALLOWED_ORIGINS` to a comma-separated list for a preview
environment. The origin check is browser policy.

The `quran-com-mushaf` directory owns the read entry point, Deno configuration
and scheduled refresh. It serves `/pages/<number>` from the shared
publication store. The Pages workflow selects `quran-com-mushaf` when its release inputs change. Verify the retained page and numbered pages 1, 2,
3, 302 and 604, including canonical content, page identity and font digests.
The previous `quran-mushaf` slug was retired after the Pages cutover. The read
handler retains that path prefix for rollback. If a rollback needs the previous
public URL, restore a known-good compatible deployment before changing the
Pages setting. [Retirement record](https://github.com/usmaanalii/personal-tools/issues/137#issuecomment-7669537122)

Verify the scheduled run, recovery and other [page 1 publication checks](https://github.com/usmaanalii/personal-tools/issues/115#page-1-public-checkpoint-approved-2026-12-07)
before enabling the Pages entry.

Run the HTTP tests with `pnpm --filter edge-functions test quran-com-mushaf/tests`
under Node 24. Run the database tests with `supabase test db` after applying
the migration in local Supabase. Keep the page data, raw snapshots, credentials
and checkpoint out of build artefacts and logs.

### Quran.com Mushaf full edition

Production published all 604 pages on 10 December 2026. Version 3 of the
`quran-mushaf` Edge Function returned pages 1, 2, 3, 302 and 604 with their
expected page numbers and font digests. The recovery drill confirmed that a
blocked Content Sync request preserved the publication and that a normal retry
advanced its revision. The 11 December manual full-edition refresh advanced
the sync timestamp and left all 604 pages published. Pages switched to numbered
navigation after that check. For routine operation, the daily refresh workflow checks the selected full
edition after a refresh succeeds or fails. The read-only check fails the
step when the last sync is at least five days old or the edition is withdrawn.
Investigate the workflow result and refresh provider access before the
seven-day read cutoff. The existing manual recovery drill proves that a
blocked provider refresh preserves the current publication and a successful
retry advances it.
[Bootstrap run](https://github.com/usmaanalii/personal-tools/actions/runs/48675213271)
· [Recovery drill](https://github.com/usmaanalii/personal-tools/actions/runs/48675430106)
· [Manual full-edition refresh](https://github.com/usmaanalii/personal-tools/actions/runs/48739361186)
· [Pages verification](https://github.com/usmaanalii/personal-tools/actions/runs/48741163777/job/149836214614)
· [Production Edge Functions](https://supabase.com/dashboard/project/igcpdfceijwqescflyub/functions)

Apply the full-edition migration and deploy the `quran-com-mushaf` Edge Function
before switching the `quran-mushaf-sync-production` environment variable
`MUSHAF_SYNC_EDITION` to `full`. The worker uses the same three Quran Foundation
resources and server credentials. It validates all 604 pages and their canonical
word joins before replacing the edition. The database updates the edition and
checkpoint in one transaction and keeps the retained opening-page projection current.
An unchanged poll updates freshness without rewriting the pages. An expired
checkpoint triggers a new Content Sync bootstrap. A withdrawn resource removes
the pages and leaves a withdrawal record so a later refresh can detect restoration.

Use the manual workflow run for the first publication. Verify numbered reads for
pages 1, 2, 3, 302 and 604, one scheduled refresh, and the recovery drill before
changing the Pages hosted URL. On the deployed reader, open page 302 directly,
select a word, then navigate to page 604 and reload it.
[Prototype deployment settings](../../apps/prototype/README.md#qurancom-source)

The full-edition endpoint returns the projection for one requested page under
`/functions/v1/quran-com-mushaf/pages/<number>`. Its expected font digest comes from
`qcf-v2-font-sha256.json` in page order. The digests were verified against the
documented Quran Foundation WOFF2 files and the corresponding Content Sync glyphs.
If a CDN font changes, verify the new font's glyph mappings against the current
page before updating the digest. Run the workflow with `rebuild_edition=true`
to publish the verified digests with a fresh projection. A mismatch keeps
the page hidden and offers a retry. [Font rendering guide](https://api-docs.quran.foundation/docs/tutorials/fonts/font-rendering/)

### Prototype privacy operations

Keep the published Privacy Policy aligned with actual operations. The
Prototype operator owns privacy enquiries, deletion requests and the
production credentials. [Quran Foundation developer privacy requirements](https://api-docs.quran.foundation/legal/developer-privacy/)

**Backups.** The production project is on Supabase Free, which does not
automatically back up the database. The operator confirmed there are no manual
production backups. If the backup setup changes, expire any backup containing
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

### Account deletion

The backend for [issue #40](https://github.com/usmaanalii/personal-tools/issues/40) validates the bearer with Supabase Auth and checks the provider session in Postgres. Under `/functions/v1/account-deletion/v1/intents`, POST creates an intent and sends a PKCE link to the account's confirmed email. POST to `/{id}/verify` consumes the code and revokes the temporary proof session. POST to `/{id}/cancel` invalidates an unclaimed intent. POST to `/{id}/confirm` can hard-delete an account after recent proof. The service role is used only inside the Edge Function. The [account-deletion contract](../../docs/architecture/edge-function-contracts.md#account-deletion-v1) specifies each request and response. The full local OpenAPI catalogue includes these signed-in operations.

Deletion email requests are limited to one per account per minute. Unclaimed intents expire after ten minutes. Requesting a new link replaces the previous unclaimed intent. Confirmation requires a verified, unexpired intent from the initiating session. The database allows one active claim per account. A duplicate confirmation or cancellation during an active claim returns `202`. Hard deletion removes the account's temporary intent records through the foreign key to `auth.users`. Bookmark and saved-word cascade checks depend on the schemas tracked by [#41](https://github.com/usmaanalii/personal-tools/issues/41) and [#43](https://github.com/usmaanalii/personal-tools/issues/43).

Set `ACCOUNT_DELETION_PLAYGROUND_CALLBACK` and `ACCOUNT_DELETION_NEXT_CALLBACK` as Edge Function settings for the apps being tested. The function adds a `deletion_intent` query parameter to the callback URL. For a callback outside the Supabase Auth Site URL origin, add an allowlist pattern with the exact origin and path followed by `[?]deletion_intent=????????-????-????-????-????????????`. The bracketed question mark matches the literal query delimiter. The remaining question marks match the intent UUID's character positions. Keep the ordinary sign-in callbacks as exact URLs. [Supabase Auth redirect matching](https://github.com/supabase/auth/blob/master/internal/utilities/request.go) The configured Prototype callback supplies the allowed browser origin. Next.js sends account commands from its server and uses `/auth/account-deletion/callback` on its configured origin. Supabase provides the URL, anon key and service-role key to the function runtime.

The v1 creation request uses `prototype` or `next`. The former root POST returns 404 after the gateway accepts the request.

Deploy the backend before releasing either client. The release gate checks allowed and rejected Prototype preflights. Before switching clients, use approved disposable accounts to verify both configured callbacks, cancellation, pending handling where reproducible, and an empty 204 after deletion. Record the function version, client revisions and results in [#200](https://github.com/usmaanalii/personal-tools/issues/200) and link the relevant [#113](https://github.com/usmaanalii/personal-tools/issues/113) evidence.

Route deletion links to the deletion verifier before handling ordinary sign-in. Send the proof code and intent with the session that requested the link. When verification succeeds, show the final confirmation and preserve the existing app session. Only explicit confirmation can start deletion.

#### Verification email copy

The shared templates in `supabase/templates/` serve email sign-in and
account-deletion verification in both apps. In the hosted project's **Authentication → Emails →
Magic Link** editor, use the [subject template](../templates/magic-link-subject.txt)
and the [message template](../templates/magic-link.html) together. The templates
select deletion wording for the two production deletion callbacks and preserve
the sign-in wording for ordinary authentication requests. Both branches keep
the provider's `{{ .ConfirmationURL }}` so the existing PKCE flow is preserved.

Check one ordinary sign-in email and a deletion verification email from each
app after changing the template. The deletion link opens identity verification
and leaves the account active until the user confirms in the app. Template
changes are managed in Supabase Auth and take effect separately from app and
Edge Function releases. New Free projects using Supabase's default mailer
require custom SMTP to edit the templates. [Supabase mailer restriction](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier)

#### Recovery and audit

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
builds for [#113](https://github.com/usmaanalii/personal-tools/issues/113).
For rollback, disable the app flags and remove the affected callback setting
from the Edge Function. Keep the recovery migration and its job in place while
any outstanding claims need reconciliation.

The [Pages release workflow](../../.github/workflows/README.md#edge-function-releases) deploys affected, eligible functions from the repository root with pinned Supabase CLI 3.0.0. It verifies each selected function before Pages publication. Keep each function's `deno.json` and `deno.lock` with its entry point and retain the relative imports into `packages/api-contracts`.

For an approved manual recovery of the Quran reader, check out the compatible revision and generate all four bundles from the repository root.

```sh
pnpm --filter prototype quran:backend
pnpm --filter prototype lane:data
pnpm --filter prototype mufradat:data
pnpm --filter prototype exec node scripts/quran-data/coverage-index.mjs ../../supabase/functions/quran-reader/coverage-data
```

Use the Docker bundler and the explicit target with CLI 3.0.0. Deploy each named function from the complete repository root using `supabase functions deploy <function> --remote=<existing-project-ref> --yes`. Docker includes the assets declared in `supabase/config.toml`. Keep the attribution and notices from the guarded generators. Use the recovery workflow to reconcile release history after a manual deploy.

## Shared contracts

[`packages/api-contracts`](../../packages/api-contracts/README.md) owns public request/response schemas and inferred types. The frontend imports schemas through workspace subpaths. Handlers use relative `.ts` imports for Deno. `quran-reader/provider.ts` validates Quran Foundation tokens, chapters and verses before use by the handler. Content and Search share an authenticated request path with independent token caches and one retry after HTTP 401. The Next app and Prototype use the shared chapters response schema.

Reader v3 validates its attributed text and optional source sections before transmission. Clients still validate incoming data across independently hosted releases.

The E2E and Pages workflows run frozen Deno entry-point checks with Deno 2.9.6 and Node handler tests. Shared-contract changes trigger both app workflows and select an Edge Function release. Hosted smoke checks v3 contracts, source enrichment and deliberate rejection of retired paths.

Release verification on 2026-10-30: Quran version 5 and hello version 3 were deployed with complete import graphs through the Supabase connector. Live checks passed for hello GET/OPTIONS/method rejection and Quran v2 content, pagination, attribution, legacy responses, CORS and invalid inputs. Provider access remains pre-live.

Prototype calls `quran-reader/v3/chapters` from the Pages origin. The Next.js lab calls the same route through its server without an Origin header. The release smoke checks exercise both callers.
