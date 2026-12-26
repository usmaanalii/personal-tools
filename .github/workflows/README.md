# GitHub Actions workflows

## Keep required checks visible on every PR

A required check must report a result even when a PR does not affect its app. A workflow-level `paths` filter can skip the whole workflow and leave that check pending, blocking the merge.

Let PR workflows start, then decide which jobs need to run. `pr-verification.yml` owns the `playwright` and `Pages quality and routing` PR checks. `deploy-pages.yml` owns the same two summaries on main pushes. It accepts a successful combined run as a validation baseline only when its `playwright` summary succeeded. It falls back to the previous Prototype push workflow's successful history while the new graph establishes its baseline. If GitHub or Git cannot provide a comparable baseline, the workflow runs full verification. `e2e.yml` is the independent read-only dispatch for full Prototype verification and can smoke-test a supplied deployment URL.

Pages, Prototype E2E and Next PR selectors compare the tested GitHub merge commit with its first parent and verify that the parent matches the event's base SHA. A missing or mismatched base selects verification conservatively. The comparison records both paths of a move and includes deleted files. The PR selection job summaries show the baseline, tested revision and whether missing comparison data forced verification. Prototype also reports its push comparison against successful verification history. Unexpected Git failures fail the selection job. Pages and Vercel keep their existing production release baselines and recovery decisions.

[Verification input ownership](../../scripts/release-shared/verification-inputs.mjs) drives the PR and push verification workflows. It records the workspace consumers, the Prototype stories and QUL assets used by Storybook, and the Reader generators and pinned sources used by Edge Functions and Prototype. Changes to workspace configuration or lockfiles select all application checks and Biome. Paths without a known owner select every verification task. Manual Prototype and lint runs verify their full scopes. Pages and Vercel compare verification against successful workflow history and compare publication independently against the last verified deployment. Selected releases retain their full pre-publication checks.

When adding a workspace dependency or export, check that changes to its exported files select the affected consumers in CI. Run `node --test scripts/prototype-e2e/verification-inputs.test.mjs` before pushing.

On PRs and main, the shared integration job runs selected Prototype Vitest, function Vitest and frozen Deno checks once against the tested revision. Function-only checks and backend releases use the `functions` install scope. It includes the root OpenAPI tools, Edge Functions and their workspace dependencies. Prototype checks also install the frontend. Python runs the dictionary generators. The independent Prototype browser job runs production-build journeys with its local Deno dictionary server. Both entry points call `pages-artifact.yml` for release-policy tests. When site verification is selected, Prototype and Storybook build in separate jobs. The Storybook job also runs standalone catalogue presentation and accessibility checks. Pages then assembles both outputs and tests the site. Function-test-only changes run the function suite and frozen Deno without installing Chromium.

Each PR summary requires successful selection and successful completion of the jobs and suites it selected. A summary for an unaffected consumer requires an explicit unaffected selection. All four named checks still report on an unaffected PR. Main pushes and the Pages production dispatch use `deploy-pages.yml` for release selection, verification, publication and hosted smoke. Publication uses the selected tests and Pages artifact from its own queued run. The Prototype browser job reports independently and is outside the publication prerequisites, although it still finishes within the workflow's queue slot. The PR graph uses temporary artifacts within the run for assembly. The release builds and verifies its own artifact.

The Vercel workflow uses a project list and an always-running summary check for the same reason.

A job-level `if` without a status function implicitly requires `success()`. A skipped upstream job can therefore skip a downstream release job even when an intervening summary succeeds. When a release must proceed after intentionally skipped checks, use an explicit status function such as `!cancelled()` and explicitly require successful selection and quality results. Verify the selected, skipped, failed and cancelled paths; never use the status function alone to bypass release gates.

To verify a change to PR cancellation, open two draft PRs that exercise the changed workflow. Wait until both have selected jobs running, then push a new commit to one PR. Confirm that its older run is cancelled and that its newest run and the unrelated PR both pass their required checks.

## Shared release setup

Pages, Supabase, Vercel, lint and standalone Prototype E2E jobs use the [release Node setup action](../actions/setup-release-node/action.yml) for frozen workspace installs. Each job selects its Node version and install scope. The action reads the pnpm version from `packageManager` in the root `package.json` and uses the same scope for the install filters and the cache key.

The action caches the pnpm store. The key includes the runner OS and architecture, Node version, install scope, package-manager configuration and lockfile. A lockfile change can restore the most recent compatible store for the same scope. The frozen install always runs and downloads any missing dependencies. To recover from a problematic cache, advance the store key prefix in the setup action and run cold.

Prototype browser and published Pages verification restore Chromium binaries for the installed Playwright version, Linux distribution and runner architecture. Each run installs system dependencies and invokes Playwright's binary installer, which downloads any missing binaries. The cache directory carries no Playwright authentication state. Pip and Deno stay uncached because the measured Ruff install and frozen Deno check were short.

The release scripts share a [GitHub repository client](../../scripts/release-shared/github.mjs) for metadata reads. Each platform owns its deployment baseline and release decisions. Treat changes to the setup action and shared release client as release inputs for their consumers.

## Vercel workspace apps

`next-app.yml` reads `scripts/releases/projects.json`, chooses the affected apps, and calls `vercel-app.yml` for each one. PRs compare the base and proposed changes and receive no production credentials. Main pushes compare against each project's last successful GitHub environment deployment. This picks up changes left behind by a failed or superseded release, even after an unrelated push. If CI cannot find a starting commit or work out what changed, it runs the project's checks and release steps. A manual run on `main` runs all configured projects and needs no deployment URL.

Next.js uses the shared input map for verification and release selection. Pushes that only change Storybook files skip both Next.js jobs when there are no pending Next.js inputs. Pages owns the Storybook catalogue build and its browser checks.

Each selected app installs dependencies with the frozen lockfile and runs quality, coverage and browser tests against a production build with a fake local backend. The release job can access the project's protected environment only after that app's checks pass, and only on main.

The change-selection job installs the root workspace dependencies with the frozen lockfile before running release-safety tests. Those tests use MSW at the HTTP boundary and run without production credentials. App dependencies and browser installation remain in their owning verification jobs.

The release job uses Vercel CLI 65.8.0 to build with production settings and upload to a new URL without changing the public domain. It tests that deployment against the real backend, points the public domain at the same build, checks the domain's deployment ID, then tests the public website. Action versions are pinned to commit SHAs. Each project's releases run one at a time, and a newer run cannot automatically cancel a release in progress.

Complete the setup in [the Vercel release runbook](VERCEL_RELEASES.md) before enabling releases. The Next app needs a GitHub environment named `vercel-next-production` and credentials configured there; source changes alone do not set them up. The runbook also covers adding another app and recovering from failures.

The caller passes the two deployment secret names explicitly, and the reusable workflow requires them. Their values come from the release job's GitHub environment. Keep this forwarding when adding another caller; GitHub otherwise supplies empty values even when the environment secrets exist.

Require **Next.js quality and E2E** and **Biome lint** in branch protection. The first check accepts a skipped app job only when successful selection explicitly reports no affected apps. It fails when selection fails or when selected app work fails, is cancelled, or is skipped. Coverage keeps `NODE_ENV=test`. Production build output, environment files and browser login state are never cached or uploaded as artifacts.

## Repository lint

`lint.yml` selects Biome and Ruff from their respective inputs on PRs and main pushes, using successful lint history for main. Manual runs select both tools. When Biome runs, the job installs the frozen workspace and runs `pnpm typecheck:all` before lint and formatting checks. Ruff installs from `requirements-lint.txt` on Python 3.12 when selected. The **Biome lint** check reports the results under the existing branch protection name.

Generated output follows `.gitignore`. Biome also excludes generated Next.js declarations and `pnpm-lock.yaml`. Its formatter skips the pinned Quran foundation snapshot to preserve its recorded checksum, while lint still checks that file. Biome leaves import organisation disabled. Ruff checks Python import order. The separate Next.js quality job runs the app's additional Biome lint rules and checks its formatting with Biome.

## Prototype Quran reader

The Pages and Prototype E2E workflows use Node 24. Both run the separate Edge Function API-contract suite. This does not change the root Node pin or the separate Next.js job.

Prototype and Edge Function inputs select Prototype E2E. The Prototype agent guide and the Quran function README are excluded from that decision. If either changes alongside a runtime input, the selected checks still run. The workflow runs frontend Vitest tests and `pnpm test:functions`, builds the static production files, then uses desktop and mobile browsers to check routing, refresh and layout under `/personal-tools/`. There is no SPA fallback. The browser checks use fixture content; detailed page and handler tests use Vitest with MSW supplying HTTP responses.

Changes in `packages/auth/**` trigger Prototype E2E and select the Pages and Next.js apps. An auth-only change reuses the verified Supabase backend.

To check an existing deployment against real services, run the workflow manually with `deployment_url`. Include the path prefix and trailing slash. That input runs `test:smoke`; the E2E workflow does not deploy anything.

The Pages workflow deploys and verifies required Supabase changes before publishing the site. Backend-only recovery still runs the selected integration suites and release policy checks. It builds the Pages artifact when a changed input selects Pages verification or the release will publish Pages. Quran Foundation credentials belong in Supabase function secrets. The Pages build uses the existing public Supabase variables. See [Edge Function releases](#edge-function-releases) and the [Quran function README](../../supabase/functions/quran-reader/README.md).

### Database verification

PR verification, the main Pages workflow, and a manual **Prototype / Run full verification**
run each call the same database workflow once when selected. A manual Pages
dispatch runs the full verification as well and can publish to production.
For a read-only database verification, use the manual Playwright workflow.

The job uses the pinned Supabase CLI and a disposable runner-local Docker
database. `supabase db start` applies repository migrations and
`supabase test db` discovers the pgTAP suites under
`supabase/tests/database/`. CLI 3.0.0 defaults to the local database. The job
has no production credentials and stops the local instance after testing. It
checks the [generated database reference](../../docs/database/schema.md) against
the same migrated instance before running pgTAP.

When a Pages feature depends on a database migration, verify its version in the
migration history of the Supabase project that Pages actually uses and confirm
the required schema exists. For private features, run the affected flow signed
in and record that result separately from Pages publication and local database
tests.

Database inputs include migrations, pgTAP files, Supabase configuration,
declarative schema and seed paths, the schema reference and its generator, and
the workflows that run the suite.
There is no pnpm dependency on this path. Known frontend-only and documentation
changes skip the database, while an unavailable comparison or an unowned path
selects it conservatively. On main, the `playwright` check includes the database
result so a failed suite cannot advance the verified comparison baseline.
The Pages quality check also requires the selected database job to succeed.
Supabase Edge Function deployment and Pages publication require that quality check.

When changing a database release gate, rehearse it on a scratch branch with a
passing run and a deliberately failing pgTAP test. Keep the release job
dependencies and gate conditions, and replace deployment steps with success
markers. Confirm the passing run reaches both markers and the failing run fails
both required checks and skips both markers.

| Existing suite or command                                              | CI coverage                                                                 |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Prototype Vitest, Edge Function Vitest, frozen Deno                    | Selected shared checks on PR and main, and standalone manual verification   |
| Next Vitest and local production build E2E                             | Selected Vercel quality, with Vitest run in coverage mode                   |
| Prototype production build E2E, Pages artifact and Storybook catalogue | Selected Prototype and Pages browser jobs                                   |
| Prototype and Next hosted checks                                       | Deployment workflows or the manual Prototype workflow with a deployment URL |
| Pages and Vercel release policy tests                                  | Pages quality and Vercel selection respectively                             |
| Prototype selector tests                                               | PR and main selection and the manual Prototype workflow                     |
| Supabase pgTAP                                                         | Selected database verification and manual full verification                 |

Watch, coverage and workspace-wide commands wrap the same cases. CI runs the
underlying suites once per verification path. The database job runs in parallel
with app checks. Compare its setup, test and total job times on an affected
hosted run, and confirm the job is skipped on unaffected runs.

## Shared style guide

Changes in `packages/design-tokens/**` or `packages/ui/**` cause Pages, Prototype E2E and Next checks to run, including the PR change-detection steps. Pages builds and checks the shared UI Storybook catalogue as part of its combined artifact. Next independently builds and checks its consumer; it does not repeat the catalogue build.

The short frontend/function Vitest suites remain in Pages to prevent publication on failure and in Prototype E2E for independently dispatched verification. Pages browser checks cover artifact assembly, nested catalogue assets and route refresh. The separate `test:catalogue` step checks semantic control mapping, portal typography and responsive composition in the standalone Storybook build. It also runs axe against every indexed story in Chromium. An axe violation fails **Pages quality and routing** on selected PR and release runs. Prototype's browser suite covers app routing, focus and responsive integration. Detailed state behaviour belongs in Vitest.

The connection browser journeys run axe accessibility scans alongside their short route and action checks.

Prototype's #20 dictionary journey calls the actual local Quran Deno entry point
with generated, pinned Lane assets. Playwright owns that server on port 8000,
starts it with empty provider credentials and restricted permissions, and builds
the frontend against its local URL. Verse/provider responses remain fixtures.
Deno 2.9.6 is installed before the browser step. The dictionary check covers
native reading, request timing, source content and accessibility through the
production frontend; it does not prove the hosted Supabase gateway or deployment.

## Shared API contracts

Changes to `packages/api-contracts/**` cause Pages, Prototype E2E and Next verification to run, including PR change detection. Runtime changes under an eligible Edge Function directory select that function through the Pages workflow. Changes confined to function test directories select Edge Function checks and Biome. With a verified release baseline, those test changes reuse the deployed bundle and Pages artifact.

The shared integration job and the independent Prototype dispatch install Deno 2.9.6 and run `pnpm --filter edge-functions check:deno` with frozen lockfiles for `quran-reader`, `quran-com-mushaf` and `account-deletion`. The Mushaf check covers the read endpoint and the scheduled sync worker. Each runs the Node/MSW handler tests when function work is selected. The Deno check covers imports and types. Hosted verification and provider credentials belong to the deployment jobs. Deploy and verify the Reader backend before publishing the frontend that uses it.

## Combined Pages artifact and Storybook

`deploy-pages.yml` is the only Pages deployment owner. The read-only `pr-verification.yml` compares the tested merge commit with the PR base and uses the verification input policy to select Pages artifact and function checks independently. Changes limited to the Next app or confirmed documentation skip Pages work. An unavailable comparison selects all Pages checks. These jobs use Node 24 and frozen workspace installations.

A new commit cancels the previous Pages and Prototype verification run for the same pull request. Other pull requests keep running in their own groups.

The **Pages quality and routing** check passes when selected quality work succeeds or when successful selection confirms an unaffected change. It fails when selection fails or selected work fails or skips. This check can be required in branch protection.

Every push to `main` enters verification and release selection. Pages and Supabase use separate deployment histories. A successful backend job records a verified Supabase baseline after all selected functions pass. A run that skips the backend job leaves that baseline in place, even when Pages publishes. If the latest backend attempt failed or its status or Git comparison is unavailable, select every eligible function. This also repairs a partial release after a revert. The first release without a verified baseline uses the same full selection. A frontend-only change with a verified backend reuses it. Changes to `deploy-pages.yml` select both releases.

The Reader asset build uses the Edge Functions manifest and the workspace lockfile. A change to either file selects the Reader even when only a frontend dependency changed. A workspace lockfile change also selects Pages. Other functions still follow their own inputs.

The shared Pages workflow downloads the Prototype output to `apps/prototype/dist` and the embedded catalogue to `dist/storybook/` beneath it. Both downloads use artifact IDs from the same run's build jobs. If a verification retry needs an expired intermediate artifact, rerun all jobs to rebuild both outputs. The assembly job runs the existing API documentation tests and generates the approved reference under `dist/api-docs/` using its frozen viewer install. Keep `install-scope: pages` in the assembly job because the OpenAPI generator imports `zod-openapi` from the workspace root. The assembly compares the generated public contract with the published
OpenAPI JSON using the checksum-pinned oasdiff CLI. An error blocks the
quality gate before backend and Pages publication. For an owner-approved
retirement, record only the exact change in
[`approved-breaking-changes.txt`](../../scripts/api-docs/approved-breaking-changes.txt)
and link the approval. Keep the full signed-in catalogue local. API docs
tooling and its isolated lockfile select Pages. They reuse the verified Supabase deployment when no backend inputs are pending. When publication is selected, the assembly job uploads the complete directory after its routing checks pass, and the deployment job publishes that exact artifact. A single production concurrency group spans selection, checks, Supabase deployment and Pages publication. A newer push queues while a production release is running. The workflow checks the current `main` revision before starting either production write. PRs have a separate workflow with read-only permissions.

When selection requests Pages, **Verify the published Pages site** fails if publication was skipped or failed. After publication, it runs `pnpm test:pages` against the public site to check its routes, direct links and refreshes.

If Pages published successfully and a smoke check warrants a retry, confirm the same revision is still live and rerun only **Verify the published Pages site**. That job checks the existing deployment.

The prefix-aware static server has no SPA fallback. Browser checks load page shells directly and after refresh, and load the Storybook index/manager/preview through nested URLs. The local Quran check uses the existing HTTP fixture because the page waits for chapter data; the hosted Quran check does not intercept that API. In either mode, the coverage keyboard test supplies a lookup fixture, the font-fallback test blocks Google Fonts, and the Foundation Storybook examples use fixture data. Other deployed routes and Storybook assets are loaded from Pages. The prepublication check consumes the built artifact without rebuilding it. A failed test or build prevents upload/deployment.

For local verification, [install the API reference viewer](../../supabase/functions/README.md#preview-the-api-reference), then run `pnpm build:pages` and `pnpm test:pages` against the combined site. Rebuild standalone Storybook with `pnpm --filter @scratch-pages/ui build:storybook` before running `pnpm test:catalogue`. Both build modes write to `packages/ui/storybook-static/`, and the mode determines how Prototype links and QUL assets resolve. In CI, the Storybook job uploads the embedded output before building standalone Storybook into the same directory.

Before publishing: install Chromium with `pnpm --filter prototype exec playwright install --with-deps chromium`, run `pnpm build:pages`, then `pnpm test:pages`. For an existing public deployment, run `PLAYWRIGHT_BASE_URL=https://usmaanalii.github.io/personal-tools/ pnpm test:pages`; no local server or build runs, and the fixture and failure-interception cases described above still apply. Record the commit SHA, Pages run and hosted result on #33. The first hosted check passed on 2026-11-02 for commit `8a5706d` ([Pages run](https://github.com/usmaanalii/personal-tools/actions/runs/41484993463)); root Quick access now includes the verified Storybook URL.

Every queued push still runs its selected checks. If a newer commit reaches `main` before selection or by the end of quality checks, the older push records a skip in the job summary and leaves both production environments untouched. A failed GitHub lookup still fails the run.

Once a production job starts, each write still requires the current revision. If `main` advances at this stage, the run can fail after some functions have changed. Check the release summary and the next run for the current revision before starting manual recovery.

To recover Pages, fix or revert the change through the approved commit and push workflow, or start a fresh dispatch on `main`. Keep Prototype and Storybook together. Check the public routes after release. A failed prepublication run leaves the previous Pages deployment serving.

## Edge Function releases

Before enabling the workflow on `main`, configure the GitHub Actions environment `supabase-production` and restrict it to `main`. Confirm the existing `github-pages` environment permits `main`. Check that older Pages runs have finished before cutover.

- Set the environment variable `SUPABASE_PROJECT_REF` to the existing project reference. Its HTTPS URL must match the repository's `VITE_SUPABASE_URL`.
- Set the environment secret `SUPABASE_ACCESS_TOKEN` to a Supabase Management API access token with access to read and deploy Edge Functions in that project. The Supabase CLI may also require project or production branch read access. The Quran reader reads its environment selector, credential pairs and allowed origins from Supabase secrets. See the [environment switch and rollback guide](../../supabase/functions/quran-reader/README.md#production-access).
- The PR checks run the contract suite, frozen Deno checks and release-policy tests without deployment credentials. The production job uses pinned CLI 3.0.0 with Docker and generates all four licensed bundles when it selects the Quran reader. See [Edge Function deployment](../../supabase/functions/README.md#development-and-deployment).

### Function eligibility and selection

Add an enabled `[functions.<slug>]` table to [`supabase/config.toml`](../../supabase/config.toml) and commit `supabase/functions/<slug>/index.ts` or the configured `entrypoint`. The release discovers the target from that table and file. Leave a local-only function unlisted, or set `enabled = false` in its table. Removing the table or entry point takes the slug out of release selection. Retirement from the hosted project is a separate operation.

Keep function-owned code and files in its directory. Put cross-function runtime modules in `supabase/functions/_shared/` and shared API contracts in `packages/api-contracts/`. Changes to these shared inputs select all eligible functions. Changes to an individual function's deployment settings, entry point, import map or files matching `static_files` select its consumers. Keep cross-function assets and import maps explicit in the configuration. Changes to global configuration or shared release tooling select all eligible functions. Colocated tests, shared test setup and documentation are excluded from backend selection.

### Verification and recovery

Each selected function must report an active Supabase version with the configured JWT setting. The version must advance unless the CLI confirms that the hosted bundle already matches. The Quran reader also runs its hosted API and asset checks. When Pages starts using a new Edge Function route or response shape, add a hosted probe to the backend release gate that checks the response fields the frontend needs. Vocabulary learning checks Pages-origin CORS and confirms that its handler rejects an anonymous request. The Pages gate keeps the account-deletion CORS check. For a deletion contract change, complete the signed-in email callback before switching clients. [Account-deletion rollout](https://github.com/usmaanalii/personal-tools/issues/40)

Run `pnpm test:release:pages` locally with Node 24 and Python 3.11 or later. It exercises release selection, the deployment and smoke scripts with fixtures, and the Pages gate.

Set a compatibility window in the rollout plan before retiring a public Edge Function, including when callers move to an existing endpoint. Start it after the last known caller has migrated and the replacement has passed live checks. Review invocation logs across the window to confirm that client traffic has stopped, excluding rollout probes. Record any owner-approved exception in the rollout issue. Before deleting the old function, verify a release with the old slug removed from the deployment configuration and any hosted probes.

After deleting a retired Edge Function, verify that its former public URLs return HTTP 404 and rerun the live client journey against the replacement.

Check the run summary for each selected function's reported version and verification result. If a deploy or check fails, the job skips the remaining targets and blocks Pages. Some changes may already be live. Compare the summary with the live versions, fix the cause, then dispatch a fresh run on `main` with `gh workflow run deploy-pages.yml --ref main` after production approval. A fresh dispatch also recovers Pages after a successful backend release. Add `-f force_backend=true` to redeploy and verify every eligible function. Use a fresh dispatch for production recovery because reruns can reuse earlier gate results. Runs created before this workflow change retain their original job graph.

If a code rollback is required, verify the reverted backend supports the Pages revision currently serving traffic. Push the reviewed revert to `main` through the normal approval process and let the workflow redeploy and verify it. For an emergency manual deploy, first ensure the production workflow is idle. Record the compatible revision, function versions and hosted smoke, then reconcile history with a forced fresh dispatch before resuming Pages releases.
