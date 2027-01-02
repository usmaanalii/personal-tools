# GitHub Actions workflows

Use this guide to find a check, understand a skipped job or recover a release. A manual verification can run without publishing. Dispatching a production workflow on `main` can change the live site.

| Task                            | Workflow                                                                                    | Result                                                                                                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Check a PR                      | [Prototype and Pages](pr-verification.yml), [Next.js](next-app.yml), [lint](lint.yml)       | Required summaries report even when selection skips unaffected work.                                                                                                                     |
| Run full Prototype verification | [E2E](e2e.yml)                                                                              | Read-only. Supply `deployment_url` with its prefix and trailing slash for live smoke.                                                                                                    |
| Deploy Supabase or Pages        | [Pages release](deploy-pages.yml)                                                           | [Verify the backend](#edge-function-releases) before publishing [the combined site](#combined-pages-artifact-and-storybook).                                                             |
| Release Next.js                 | [Vercel apps](next-app.yml)                                                                 | [Stage, check, promote and recover](VERCEL_RELEASES.md).                                                                                                                                 |
| Refresh data                    | [Mushaf sync](quran-mushaf-sync.yml) or [private catalogue](quran-vocabulary-catalogue.yml) | [Monitor the edition](../../docs/operations/mushaf.md) or [prepare the vocabulary import](../../docs/architecture/quran-vocabulary-identities.md#publish-the-private-library-catalogue). |
| Enable production deletion      | [Account deletion](account-deletion-production.yml)                                         | [Check callbacks and recovery](../../docs/operations/account-deletion.md) before enabling clients.                                                                                       |

## Supabase QA preview access

[Sync Supabase QA access](preview-access.yml) reads open PRs targeting `main`. It accepts same-repository branches from human owners, members and collaborators. Only the Vercel bot's Ready row for `usyyys-projects/personal-tools-preview` can grant new access. Keep Vercel Authentication on and use [disposable QA accounts](../../apps/prototype/README.md#shared-supabase-qa-project).

During a rebuild, the bot's Building row can keep an existing branch URL active. The job checks that the managed Auth callbacks reproduce the saved Reader allowlist digest. If they disagree, only Ready rows qualify. Closing the PR removes access even during a build.

On [personal-tools-preview](https://vercel.com/usyyys-projects/personal-tools-preview/settings/build-and-deployment#deployment-retention-policy), keep **Pre-Production Deployments** at **1 day**. Use the branch URL for QA. [Vercel retains the latest preview](https://vercel.com/docs/deployment-retention) while the branch exists and its PR is open. Older deployment links can expire. Closing a PR removes that retention exception. Cleanup runs separately from the Supabase sync.

The job runs on PR changes and Vercel comment updates. Only one sync runs at a time. It updates `QF_ALLOWED_ORIGINS` and the exact `/quran-translation-grammar/` redirects independently, leaving unrelated redirects alone. It waits for both writes and reports any failures. With no eligible previews, the Reader receives two empty entries (`,`). Deleting the secret would enable the Pages default.

[PR verification](pr-verification.yml) and [Pages selection](deploy-pages.yml) run the QA access and migration tests without QA credentials or a workspace install. The privileged sync repeats them on `main` before contacting Supabase.

Changes limited to `scripts/preview-access/`, `preview-access.yml` and `qa-backend.yml` select the applicable lint checks. They do not trigger an app or backend release on their own. Check the comparison baselines if a release runs anyway. An earlier change may still need to ship.

If access is missing or stale, check the PR's Ready row and the latest run. Run the workflow manually on `main` to retry. An hourly run also repairs missed events. Check the [QA redirect list](https://supabase.com/dashboard/project/bponobzvbmaxxawybiac/auth/url-configuration) and repeat the Reader lookup. Origin checks govern browser requests. Keep row-level security and account checks enabled.

GitHub's [public repository policy](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target) blocks `pull_request_target` by default. The **Supabase QA preview events** exception targets only `.github/workflows/preview-access.yml`. Allow only `pull_request_target`, `issue_comment`, `workflow_dispatch` and `schedule`. Keep checkout on `main` and never run PR code in this job.

For rotation, create a 90-day [scoped token](https://supabase.com/dashboard/account/tokens) for **Personal Tools QA → personal-tools-qa** only. Grant read and write for **Project settings**, **Auth config** and **Edge function secrets**. [Updating Auth](https://supabase.com/docs/reference/api/v1-update-auth-service-config) requires both `auth_config_write` and `project_admin_write`. The latter can also delete this project. Keep the token out of Vercel. Replace `SUPABASE_QA_ACCESS_TOKEN` in the `supabase-qa-previews` GitHub environment restricted to the `main` branch. Verify a manual run before revoking the old token.

### Clean up opted-in previews

The **Clean up opted-in previews** job in [Sync Supabase QA access](preview-access.yml) removes registered QA origins and Vercel branch flags after a same-repository PR closes or merges. Hourly and manual runs on `main` recover missed events. The job never enables a feature. Reader access and readiness run independently.

Vocabulary is the first consumer. Follow its [setup, verification and recovery guide](../../docs/operations/vocabulary-previews.md) before setting `QA_VOCABULARY_CLEANUP=true`. The Reader's empty comma list breaks the Vocabulary function, which requires at least one entry.

The job serialises runs and processes enabled features one at a time. A conflict between feature definitions stops the whole job before any write. If one feature fails its ownership checks or a provider request, the job attempts the remaining features and reports failures by feature ID. Check both providers for each affected feature before retrying.

#### Register another feature

Use this path for a feature with its own comma-separated QA origin secret and a dedicated branch flag in `personal-tools-preview`. Keep the Reader's automatic registration and Auth redirects in the existing sync job.

1. Add a reviewed definition to [cleanupFeatures](../../scripts/preview-access/cleanup-features.mjs). Give it a unique lowercase `id`, Vercel `flag` and Supabase `secret`. Verify that no other job owns either setting. Set `emptyValue` to the exact non-empty string the Edge Function accepts with no real preview enabled. Keep provider targets and setting names in trusted code on `main`.
2. In [preview-access.yml](preview-access.yml), group the repository switches with `||` inside parentheses in the cleanup job's existing condition. Pass the new `QA_<ID>_CLEANUP` and `QA_<ID>_PERMANENT_ORIGINS` variables explicitly to the cleanup step, using the uppercase ID. Reuse the protected environment, credentials and concurrency group.
3. Add a test alongside the [isolation cases](../../scripts/preview-access/cleanup-isolation.test.mjs). Check the actual consumer's last-origin behaviour, two features on one PR, a disabled switch and recovery after a refused deletion. Run `node --test scripts/preview-access/*.test.mjs` and [lint the workflow](#repository-lint).
4. Document the feature's opt-in and permanent origins. Use `qa-<id> #<PR number> <branch origin>` as the exact note on the Preview-only branch flag. Keep the repository switch unset until the inventory, credentials and activation are approved. An environment setting or PR comment alone cannot register a new feature.

### Check a preview against shared QA

After access sync, find the PR and commit in the **Shared QA** summary. A green job can include waiting or partial previews.

- **Waiting for Vercel** means the current commit has no matching Ready deployment yet.
- **Waiting for QA registration** means the deployment is Ready, but the sync did not register that PR, full commit and branch origin together. This can happen when Vercel finishes between jobs. Wait for the next Vercel comment update or hourly sync. Neither waiting state confirms QA access.
- **Checks passed** covers the deployment, browser origin, all 114 chapter IDs, Google authorisation redirect and PR migration versions. **Partial** lists dependencies that still need attention. Keep required CI, signed-in QA and review separate.

Missing or malformed sync output fails readiness. A failed check leaves other rows visible and fails the job. For a Reader 403 after registration, check the exact branch origin and QA Reader configuration before retrying.

Use three [GitHub environments](https://github.com/usmaanalii/personal-tools/settings/environments). Restrict each to the `main` branch before adding any secret. Use separate 90-day tokens for **Personal Tools QA → personal-tools-qa** only. Keep the access token above unchanged.

| Environment            | Secret                     | Purpose                                                             | Repository variable for expiry |
| ---------------------- | -------------------------- | ------------------------------------------------------------------- | ------------------------------ |
| `supabase-qa-previews` | `SUPABASE_QA_ACCESS_TOKEN` | Register and remove origins and callbacks                           | `QA_ACCESS_EXPIRES_ON`         |
| `supabase-qa-checks`   | `SUPABASE_QA_READ_TOKEN`   | Read QA database and function metadata and check for catalogue rows | `QA_READ_EXPIRES_ON`           |
| `supabase-qa-deploy`   | `SUPABASE_QA_DEPLOY_TOKEN` | Same reads plus database writes for reviewed SQL                    | `QA_DEPLOY_EXPIRES_ON`         |

Set each date to the dashboard expiry in `YYYY-MM-DD` format and update it on rotation. The readiness step warns if a date is missing, expired or within 14 days. Test the new credential before revoking the old one. If sync fails, check the access token first. Readiness depends on a successful sync.

From a trusted checkout with Node 24, authenticated GitHub and Supabase CLI 3.0.0, run the read-only checks locally. The first command checks Ready deployments directly because local runs have no sync output. The second command uses the signed-in Vercel CLI. It checks the preview setting names and lists up to 100 team deployments from the last 24 hours, including cancellations. The warning at 80 is an early reminder to check Vercel Usage. The count does not measure billed usage or remaining quota.

```sh
GITHUB_TOKEN="$(gh auth token)" node scripts/preview-access/readiness.mjs
node scripts/preview-access/vercel.mjs
```

### Deploy one reviewed QA migration

[Deploy reviewed QA backend](qa-backend.yml) runs only on a fresh owner dispatch from `main`. All previews share the result. A branch push never deploys SQL. Keep incompatible changes in a disposable local project.

1. Review the SQL at the full PR head SHA. Check for collisions with other open PRs, permissions, row-level security, compatibility and recovery. Test the migrations together locally. The plan validates the file selection. It cannot decide whether SQL is safe.
2. Run the following command with the open PR number, reviewed SHA and 14-digit version. Confirm the summary names the exact file and SHA. The PR may include migrations already applied to QA. The runner skips each one only after matching its version, name and ordered SQL statements against QA history. Keep applied files unchanged. If history is missing or differs, stop and investigate. Exactly one migration must remain pending. The runner fetches QA history into a temporary directory and adds only that pinned file. It rejects duplicate versions, edits, renames, removals, replays and unexpected plan targets, roles or seeds.

   ```sh
   gh workflow run qa-backend.yml --ref main -f pr="$PR" -f sha="$SHA" -f version="$VERSION" -f apply=false
   ```

3. Obtain explicit approval for that migration in shared QA. Dispatch again with the same inputs and `-f apply=true`. The job repeats the plan and checks the PR head again before writing. Dispatch one change at a time. A newer pending request can replace an older pending request.
4. Confirm the migration appears in QA history, review every preview in the new summary and repeat affected journeys. If a run stops after it may have written, check history first. Use a separately reviewed forward migration for recovery. Closing the PR removes access but leaves the schema in place.

The job never checks out a PR or deploys its Edge Function code. For function changes, review the targeted bundle, QA-only secrets, allowed origins, data rights and JWT settings separately. Require approval before deploying and verify the active revision and affected endpoints. Keep vocabulary learning disabled until the private catalogue, function and origin checks are ready. Then [enable just that branch](../../docs/operations/vocabulary-previews.md#enable-one-preview) and rebuild.

## Keep required checks visible on every PR

Check the [script inventory](../../docs/scripts.md) for the commands, step outputs and local checks each workflow uses.

Start PR workflows without workflow-level path filters. Require **playwright**, **Pages quality and routing**, **Next.js quality and E2E** and **Biome lint** to report. A summary accepts a skip only after successful selection explicitly excludes that work. Failed selection, cancellation or missing selected results must fail the check.

PR selectors compare the tested merge commit against its first parent and verify that parent matches the event base. Include deleted paths and both sides of a rename. A missing comparison or unknown path selects full verification. Unexpected Git errors fail selection. Check the job summary for the actual baseline and tested revision.

[Verification inputs](../../scripts/release-shared/verification-inputs.mjs) identify consumers of each path. Check new exports and dependencies with `node --test scripts/prototype-e2e/verification-inputs.test.mjs`. Only known documentation paths skip checks. Generated database references have their own checks. On pushes, compare verification with successful check history and publication with verified deployments independently.

When adding or moving a Prototype `AGENTS.md`, check whether the app or Storybook ships it. If it serves only as guidance, list its exact path in the verification inputs and cover it in the [release policy tests](../../scripts/pages-release/policy.test.mjs). A guide-only push still picks up pending changes since the last successful checks and deployments.

When moving a script, test the destination path alone against both verification and release selection. A rename can conceal missing ownership because the old path still selects work.

Prototype and Pages share integration checks. On PRs and pushes to main, the desktop and mobile browser jobs run in parallel. Both feed **playwright** and upload separate reports. Keep both workflow matrices in sync with the [Playwright projects](../../apps/prototype/playwright.config.ts). Pages publication depends on **Pages quality and routing** and the backend gate. Each production run builds its own artifact.

A job-level `if` without a status function implicitly requires `success()`. A skipped upstream job can therefore skip a downstream release job even when an intervening summary succeeds. When a release must proceed after intentionally skipped checks, use an explicit status function such as `!cancelled()` and explicitly require successful selection and quality results. Verify the selected, skipped, failed and cancelled paths; never use the status function alone to bypass release gates.

To verify a change to PR cancellation, open two draft PRs that exercise the changed workflow. Wait until both have selected jobs running, then push a new commit to one PR. Confirm that its older run is cancelled and that its newest run and the unrelated PR both pass their required checks.

## Affected Prototype tests

PRs and pushes to `main` run the affected Vitest UI files and Playwright journeys when changes stay within known Prototype routes or their mapped browser specs. Changes spanning several routes run the union of their tests. Open **Prototype test collections** in the **selection** job summary to see the scope, counts and excluded files.

The [collection rules](../../scripts/release-shared/prototype-tests.mjs) always include shared UI tests, infrastructure tests and browser authentication. Shared features, styles, cross-route test helpers, global or unknown inputs, missing comparisons, deleted inputs and unassigned tests keep the full suites. Pages, catalogue and deployment checks remain separate.

The [full verification workflow](e2e.yml) runs nightly at 03:17 UTC and on manual dispatch. It runs all Prototype tests, Edge Function and Deno checks, and database verification without publishing. Only manual runs with a deployment URL add live smoke checks.

Run [Verify test collections](prototype-collections.yml) manually to exercise six individual routes, two shared features, a mixed change and a full fallback. Only this diagnostic narrows shared Study and Mushaf changes. It keeps full coverage for the reading layout used by the app shell and the search text helpers shared by Study and Mushaf. Routine CI keeps full coverage for all shared features.

When a journey crosses routes, list every affected route in its entry. Check direct and indirect imports when changing shared code. Update the manual examples when consumers or paths change. Run `node --test scripts/prototype-e2e/collections.test.mjs` and `pnpm test:release:pages` after editing the rules. The latter checks every manual scenario against the tracked files. If a nightly test fails, compare it with the exclusion lists on recent pushes.

## Shared release setup

Checkout has a three-minute limit in PR verification, lint and the Pages and Next.js release workflows, including their reusable jobs. Keep full history for change selection. If checkout times out, inspect the failed job and check which writes completed before following the recovery steps for that release.

The [setup action](../actions/setup-release-node/action.yml) reads pnpm from the root manifest. Select the job's Node version and install scope. Function-only jobs include root OpenAPI tools, the function workspace and its dependencies. The pnpm store key includes OS, architecture, runtime, scope, configuration and lockfile. Frozen installation always runs. Advance the key prefix for a cold install.

Prototype and Pages cache Chromium binaries and Ubuntu package downloads separately by Playwright version, distribution and architecture. The [Chromium action](../actions/setup-prototype-chromium/action.yml) checks cached package names and SHA-256 digests against the current APT index. Playwright installs dependencies on every runner. APT downloads any missing or rejected packages. Keep browser sessions out of both caches.

For slow browser setup, check the APT download size and time even when the browser cache hits. To replace a stale package cache, bump the `chromium-apt-v1` prefix. To return to uncached downloads, revert the package cache change through the normal review process. Confirm desktop, mobile, catalogue, artifact and hosted checks still pass. Treat the action and [GitHub client](../../scripts/release-shared/github.mjs) as release inputs for their consumers.

## Repository lint

[Lint](lint.yml) selects Biome, Ruff and QA workflow validation independently. Manual runs check all three. Biome runs after `pnpm typecheck:all`. Ruff uses [the pinned version](../../requirements-lint.txt) on Python 3.12. To check the QA workflows locally, run `actionlint .github/workflows/preview-access.yml .github/workflows/qa-backend.yml`. Keep the Quran Foundation snapshot out of formatting to preserve its checksum. See [local checks](../../docs/development.md#before-committing).

## Database verification

[Database tests](database-tests.yml) run without production credentials. One runner replays migrations, checks the [generated reference](../../docs/database/README.md) and runs pgTAP. A second runner checks [ownership and real HTTP contracts](../../docs/database/ownership.md#verify-locally) on its own disposable stack. Database inputs include migrations, schemas, seeds, configuration, inventory, checker, generator, reference, workflow and tests. PRs that select function checks also select this workflow. Both Prototype and Pages summaries require the selected result.

When a Pages feature depends on a database migration, verify its version in the
migration history of the Supabase project that Pages actually uses and confirm
the required schema exists. For private features, run the affected flow signed
in and record that result separately from Pages publication and local database
tests.

When changing a database release gate, rehearse it on a scratch branch with a
passing run and a deliberately failing pgTAP test. Keep the release job
dependencies and gate conditions, and replace deployment steps with success
markers. Confirm the passing run reaches both markers and the failing run fails
both required checks and skips both markers.

## Shared style guide

Shared components and tokens select both apps. Check exact story and configuration paths in the [input rules](../../scripts/release-shared/verification-inputs.mjs). Pages owns standalone catalogue presentation and axe checks, plus embedded navigation. Next checks its consumer independently. [Storybook commands and limits](../../packages/ui/README.md#development)

## Shared API contracts

Contract edits select both apps and function checks. The integration job runs [consumer bundle checks](../../packages/api-contracts/README.md#verification-and-deployment) with the function suite, selected Vitest suites and [frozen Deno checks](../../supabase/functions/package.json). Function-only test edits can reuse a verified deployment. [Change an operation](../../supabase/functions/README.md#change-an-operation) before adding or retiring a route.

## Combined Pages artifact and Storybook

Select **GitHub Actions** as the Pages source. [deploy-pages.yml](deploy-pages.yml) coordinates two jobs in the same run.

- A new push to `main` can replace an older push’s [verification](pages-verification.yml) while it is still testing or building. Manual recovery runs have independent verification. Each PR still cancels only its own older checks.
- [Production](pages-production.yml) waits for **Pages quality and routing** and, on pushes, **playwright**. One queue covers the release decision, backend deployment, Pages publication and hosted checks. New pushes can verify while this work finishes. Never cancel an active production job to clear the queue.

Changes limited to Prototype Vitest or Playwright specs keep their verification checks and skip publication when the last deployment is current. Other files under `tests/` can ship with the site. For example, the Recitation Library story imports `rumble.m4a`.

### Build and check locally

Use Node 24. [Install the API viewer](../../supabase/functions/README.md#preview-the-api-reference) and set [Prototype variables](../../apps/prototype/README.md#tests). Run in order from the root.

```sh
pnpm --filter prototype exec playwright install --with-deps chromium
pnpm build:pages
pnpm test:pages
pnpm --filter @scratch-pages/ui build:storybook
pnpm test:catalogue
```

Both Storybook modes write to `packages/ui/storybook-static/`. Rebuild standalone before testing the catalogue. Its links and QUL asset paths differ from the embedded build.

### Assemble and publish

1. [Pages assembly](pages-artifact.yml) builds Prototype and the embedded catalogue on one runner. It copies the catalogue into `dist/storybook/` before adding the API reference. Release policy and standalone catalogue checks run in parallel with assembly. All three jobs must pass before publication.
2. Keep `install-scope: pages` for root OpenAPI dependencies. Build only the approved reference with the frozen viewer under `dist/api-docs/`. Compare it with the published JSON using checksum-pinned oasdiff. An error blocks both releases. For an owner-approved retirement record the exact exception and approval in [approved-breaking-changes.txt](../../scripts/api-docs/approved-breaking-changes.txt).
3. Test static entries and refresh without SPA fallback, including nested Storybook assets. Upload the checked directory intact. Verify required backend changes and the deletion preflight before publication. A failure before publication leaves the previous site live.
4. **Recheck production releases** compares the same revision with both deployment histories again after entering the queue, even for a planned skip. A newer successful deployment can remove work. A newly required Pages artifact, function or JWT setting outside the verified plan blocks the release. Inspect the summaries and request a fresh approved dispatch on current `main`.
5. A superseded push skips production at the recheck. Each write also checks current `main` and the run attempt. A later push can interrupt a partially completed backend release. Inspect the function versions before recovery.

### Verify or recover Pages

Before reporting a release as live, confirm that both `deploy` and **Verify the published Pages site** succeeded on a revision containing the intended changes. If publication was skipped, follow the newer queued release through verification.

The [hosted workflow](pages-hosted.yml) receives the deployment result and URL with read-only access. **Verify the published Pages site** fails if a selected publication failed or was skipped. It checks out the test dependencies and loads public assets from the deployed site. To repeat the check locally, run `PLAYWRIGHT_BASE_URL=https://usmaanalii.github.io/personal-tools/ pnpm test:pages`. Hosted Quran requests use the live service. The coverage keyboard case still supplies data, the font failure case blocks Google Fonts and Foundation stories use fixtures.

After a successful deployment, **Review live Impeccable findings** scans the published Prototype routes in parallel with verification. It uses the existing read-only checkout and Chromium setup. The job summary separates new findings from reviewed exceptions at phone and desktop widths. The [scan guide](../../apps/prototype/README.md#rendered-impeccable-scans) covers replay and the JSON artifact. A failed scan or upload warns that the report is incomplete. The job is advisory and leaves the required hosted checks intact.

Pages uses three workers in CI and two locally. Pages and catalogue checks skip trace recording in CI. Run them locally with `CI` unset to retain traces on failure.

For a smoke-only retry confirm the same revision is live, then rerun just **Verify the published Pages site**. For recovery, fix or revert through the approved workflow or dispatch a fresh run on `main`. Verify public routes afterwards. Keep Prototype, Storybook and the API reference together.

### Compare hosted checks

On the first attempt after a successful publication, **Compare focused Pages checks** runs alongside the required hosted job. It runs [29 Pages cases](../../apps/prototype/tests/pages/hosted-comparison.txt) and then the [Reader smoke checks](../../apps/prototype/README.md#deployment-smoke) on desktop and emulated mobile. It has read-only access and a five-minute timeout. The production queue waits for all hosted jobs to finish. Only the full hosted job determines whether live verification passed.

Compare the browser step times for the same revision. Record the Reader step separately and include it in the candidate total. Inspect failed steps even on a green release. Both reports must be complete with no skips, failures or flaky results. The Reader report must include the sign-in and content journeys on each device. If a smoke file or project moves, update the expected pairs in [the hosted workflow](pages-hosted.yml).

The homepage case requests the linked pages after reload and expects HTML under the deployment prefix without redirects. Keep the Vocabulary logo case to cover direct entry to Library, Search and Surahs. Retain the Storybook audit link and the 320px logo check. Both have caught failures after publication. If a title changes, update the list and check `pnpm test:pages --test-list tests/pages/hosted-comparison.txt --list` from the repository root.

Keep the full artifact and hosted suites required until the owner approves a separate change. If the trial delays releases, remove the comparison job through the normal review process.

## Edge Function releases

Pages and Supabase have separate deployment histories. Only a fully verified backend advances its baseline. Missing history, a failed latest attempt or an unavailable comparison selects all eligible functions. A frontend-only change can reuse a verified backend. Changes to `deploy-pages.yml`, `pages-verification.yml` or `pages-production.yml` select both releases. The Reader asset build also depends on the functions manifest and workspace lockfile.

Keep post-publication browser checks in [pages-hosted.yml](pages-hosted.yml). Changes there select Pages alone. Changes to [Prototype test collection rules](../../scripts/release-shared/prototype-tests.mjs) alone still run verification and select neither Pages nor Edge Functions. Both decisions preserve any pending production changes since the last verified deployment.

Before enabling the workflow on `main`, configure the GitHub Actions environment `supabase-production` and restrict it to `main`. Confirm the existing `github-pages` environment permits `main`. Check that older Pages runs have finished before cutover.

- Set the environment variable `SUPABASE_PROJECT_REF` to the existing project reference. Its HTTPS URL must match the repository's `VITE_SUPABASE_URL`.
- Set the environment secret `SUPABASE_ACCESS_TOKEN` to a Supabase Management API access token with access to read and deploy Edge Functions in that project. The Supabase CLI may also require project or production branch read access. The Quran reader reads its environment selector, credential pairs and allowed origins from Supabase secrets. See the [environment switch and rollback guide](../../supabase/functions/quran-reader/README.md#production-access).
- The PR checks run the contract suite, frozen Deno checks and release-policy tests without deployment credentials. The production job uses pinned CLI 3.0.0 with Docker and generates all four licensed bundles when it selects the Quran reader. See [Edge Function deployment](../../supabase/functions/README.md#development-and-deployment).

### Function eligibility and selection

Add an enabled `[functions.<slug>]` table to [`supabase/config.toml`](../../supabase/config.toml) and commit `supabase/functions/<slug>/index.ts` or the configured `entrypoint`. The release discovers the target from that table and file. Leave a local-only function unlisted, or set `enabled = false` in its table. Removing the table or entry point takes the slug out of release selection. Retirement from the hosted project is a separate operation.

Keep function-owned code and files in its directory. Put cross-function runtime modules in `supabase/functions/_shared/` and shared API contracts in `packages/api-contracts/`. Changes to these shared inputs select all eligible functions. Changes to an individual function's deployment settings, entry point, import map or files matching `static_files` select its consumers. Keep cross-function assets and import maps explicit in the configuration. Changes to global configuration or shared release tooling select all eligible functions. Colocated tests, shared test setup and documentation are excluded from backend selection.

### Verification and recovery

Each selected function must report an active Supabase version with the configured JWT setting. The version must advance unless the CLI confirms that the hosted bundle already matches. The Quran reader also runs its hosted API and asset checks. When Pages starts using a new Edge Function route or response shape, add a hosted probe to the backend release gate that checks the response fields the frontend needs. Vocabulary learning checks Pages-origin CORS and confirms that its handler rejects an anonymous request. The Pages gate keeps the account-deletion CORS check. For a deletion contract change, complete the signed-in email callback before switching clients. [Account-deletion rollout](https://github.com/usmaanalii/personal-tools/issues/40)

For a [chapter failure](../../supabase/functions/quran-reader/README.md#trace-a-chapter-failure), find `quran-reader version <n>: verified deployment <sha> in run <id>` in the backend job summary for the same project. An unchanged bundle keeps its original deployment. Follow that version back to the run that advanced it and passed verification. If there is no such record, leave the revision unknown. The current Pages SHA and later verification runs can differ from the deployed revision.

Deploy Reader before publishing the client. The backend gate checks the chapter request ID and browser exposure on success and invalid query responses. Older clients ignore the header and newer clients tolerate its absence.

Run `pnpm test:release:pages` locally with Node 24 and Python 3.11 or later. It exercises release selection, the deployment and smoke scripts with fixtures, and the Pages gate.

Set a compatibility window in the rollout plan before retiring a public Edge Function, including when callers move to an existing endpoint. Start it after the last known caller has migrated and the replacement has passed live checks. Review invocation logs across the window to confirm that client traffic has stopped, excluding rollout probes. Record any owner-approved exception in the rollout issue. Before deleting the old function, verify a release with the old slug removed from the deployment configuration and any hosted probes.

After deleting a retired Edge Function, verify that its former public URLs return HTTP 404 and rerun the live client journey against the replacement.

Check the run summary for each selected function's reported version and verification result. If a deploy or check fails, the job skips the remaining targets and blocks Pages. Some changes may already be live. Compare the summary with the live versions, fix the cause, then dispatch a fresh run on `main` with `gh workflow run deploy-pages.yml --ref main` after production approval. A fresh dispatch also recovers Pages after a successful backend release. Add `-f force_backend=true` to redeploy and verify every eligible function. Use a fresh dispatch for production recovery because reruns can reuse earlier gate results.

If a code rollback is required, verify the reverted backend supports the Pages revision currently serving traffic. Push the reviewed revert to `main` through the normal approval process and let the workflow redeploy and verify it. For an emergency manual deploy, first ensure the production workflow is idle. Record the compatible revision, function versions and hosted smoke, then reconcile history with a forced fresh dispatch before resuming Pages releases.
