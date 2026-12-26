# Releasing an app to Vercel

Use this runbook to [configure a project](#set-up-the-next-app-once), [verify a release](#how-to-verify-a-release) or [recover a failed promotion](#recover-from-a-failure).

[Next app selection](next-app.yml) chooses affected apps. The [reusable workflow](vercel-app.yml) tests each app locally, then uploads a production build to a private staging URL. The public domain stays on the previous deployment during live backend checks. CI promotes the tested build, verifies the domain points to its deployment ID and checks the public site.

Each [project entry](../../scripts/releases/projects.json) lists the Vercel team and project, app folder, Node version, test commands, public URL and GitHub environment. Commands run without a shell. The workflow controls permissions and job order. The runner uses `vercel inspect <deployment-id> --wait` and checks the deployment identity and readiness before browser verification and again before promotion.

## Set up the Next app once

1. Protect `main` so changes are reviewed before they reach production. Require **Biome lint** and **Next.js quality and E2E**. The latter keeps its existing check name and passes when a PR intentionally skips unaffected apps. It fails if change detection or an app job fails. Each project's quality and release jobs also have their own results.
2. Create a GitHub environment named `vercel-next-production` and restrict its deployment branches to `main`. Store the deployment secrets in this environment, not at repository or organisation level. Routine releases use the approval already given to the main-branch change. You can add an environment reviewer, but that will require manual approval for every release.
3. Set `VERCEL_TOKEN` directly in that environment. Use a dedicated automation account with the smallest Vercel role available, set an expiry, and choose who will rotate it. Use a separate token for each project. Some Vercel tokens grant access to a whole team; putting one in a project-specific GitHub environment does not reduce its Vercel permissions. Use a project-limited account or access group if your plan supports it. Never commit a token or send it to the agent.
4. Set up [Protection Bypass for Automation](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation) in the Vercel project. Save the matching secret as `VERCEL_AUTOMATION_BYPASS_SECRET` in the GitHub environment. Keep Vercel Authentication enabled. If the account lacks this feature, choose another authenticated way to test the deployment before enabling releases; do not disable protection or skip the test.
5. Check the IDs, app folder and Node version in `projects.json`. Keep access to workspace files outside the app root enabled, and keep the app's production Supabase variables configured on the server. Vercel Git deployments must stay disabled (`gitProviderOptions.createDeployments=disabled`, or no Git link). `vercel.json` also disables Git deployments. The runner rejects an active Git deployment setup, and a separate production deploy hook must not be enabled.
6. Approve, commit and push the reviewed implementation, then watch the main-branch run. Missing credentials stop the release before a build or upload. Record the run, commit and deployment on the owning issue. A passing local test run does not establish that CI can deploy.

Once this is set up, routine releases need no interactive login, team-access approval or URL input. PR jobs never receive production credentials. Do not change the trigger to `pull_request_target` or run PR code with those credentials.

## Which changes cause a release?

PRs compare the base with the tested merge commit. On `main`, selection looks back up to 30 deployments per environment for a successful baseline. Pending work from failed or superseded runs can ship on a later unrelated push. A missing baseline or comparison selects the project. A failed selection job stops release. A manual run on `main` checks and releases all projects.

Update [shared file ownership](../../scripts/release-shared/verification-inputs.mjs) for new Next dependencies. For additional projects list app and shared prefixes in `affected`. Workspace configuration and release tooling also select consumers.

## Why there are two builds

Local browser tests use a production build with a fixture backend. The release needs real settings, so it runs `vercel build --prod` once, uploads with `deploy --prebuilt` and promotes without rebuilding. Keep `pnpm build` as the app build command. Both jobs use the project's Node version and [frozen installs](README.md#shared-release-setup). Only successful quality checks from this run and commit allow release.

## What gets cached or saved?

| Item                                   | How it is handled                                                                                                                                                                                                                                                                         |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pnpm dependencies                      | The shared Node setup action caches the pnpm store by install scope, runtime, configuration and lockfile.                                                                                                                                                                                 |
| Local browser-test build cache         | Only the selected app's `.next/cache` is stored. The fixture-build key includes the project, OS and architecture, exact Node version, dependency and fixture configuration hashes, and commit. Compatible earlier entries seed a fresh build. Production jobs use their own staged build. |
| Production build and environment files | Kept on the temporary release runner. They are not cached or uploaded as GitHub artifacts.                                                                                                                                                                                                |
| Local test reports and coverage        | Kept for seven days. These tests have no production credentials.                                                                                                                                                                                                                          |
| Release record                         | `release-evidence/release.json` and the job summary list the project, commit SHA, previous deployment, staged deployment and verified URL, status, and failed step when relevant. The artifact lasts thirty days.                                                                         |
| Hosted browser recordings              | Traces, screenshots, videos and saved browser login state are disabled because they could contain authentication data.                                                                                                                                                                    |

Only the quality job writes the local build cache. GitHub's cache rules keep PR cache entries from becoming main-branch cache entries. The production CLI's raw output is captured but not published; only the release's identifiers and status are uploaded. `.vercel`, `.env`, `.next`, test-results and authenticated browser reports stay out of release artifacts. Production files disappear when the temporary runner is discarded; do not move this job onto a persistent runner without revisiting that handling.

All actions use fixed commit SHAs. The Vercel CLI is pinned to reviewed version 65.8.0, which was already in use for this project. Review tool updates with the lockfile and Node settings, and rerun the release simulations. Deployment tooling must not use a floating `latest` version.

If a command fails, the record keeps its exit code and failed phase. A missing executable is reported as `executable-not-found`; other process failures use `command-failed`. `pulling-settings` identifies the settings download, while `building` identifies the production build. Hints and suggested commands are never copied into the release record or executed automatically.

For a failed settings download only, the record also keeps one redacted error message, limited to 1,000 characters. It removes known credential environment values, bearer tokens, recognised key formats, private keys, URLs and email addresses before storing the message. It does not keep the full CLI output, build output or browser diagnostics. This preserves the error needed for investigation when a reason code alone is insufficient.

Every release CLI command explicitly uses `--non-interactive`. Setting `CI=1` alone does not enable structured errors in this CLI version; the flag prevents prompts and makes recognised failures available to the classifier.

Deployment success also arrives as JSON in this mode. The runner reads only the deployment ID and URL, validates their format and production target, then checks them against platform metadata before continuing. It ignores suggested commands in the response.

The upload rules exclude credential files. The Next app's tracked `.env.example` is an explicit exception because the prebuilt function bundle references that public placeholder template. Real `.env`, `.env.local` and production environment files remain excluded.

## How credentials reach a protected deployment

The workflow's `GITHUB_TOKEN` has `contents: read`. The selection job also has `deployments: read` so it can find each project's last successful release. Checkout does not leave Git credentials behind, and the reusable workflow does not use `secrets: inherit`. This setup does not deploy PR previews. Each project gets separate GitHub environment deployment statuses.

The caller explicitly passes the two secret names, and the reusable workflow declares both as required. GitHub needs this forwarding even when the values exist only in the release environment. The release job selects the environment and receives its values; the quality job has no deployment environment. Removing a required secret mapping makes workflow validation fail. The runner also checks that the values are present before doing any release work. See [GitHub's reusable workflow secret rules](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows#using-inputs-and-secrets-in-a-reusable-workflow).

The Vercel token is available only in the reviewed main-branch release step. The runner removes it before starting child build or browser commands. API requests send credentials only to the fixed GitHub or Vercel API address and never follow redirects. The workflow does not accept a deployment URL from an event payload.

Before a browser receives the automation-bypass secret, the runner checks the deployment's team, project, production environment, commit SHA and URL against Vercel's metadata. The browser setup sends the secret once to that verified address, with redirects disabled, to obtain a secure cookie limited to the deployment host. Later browser requests use the cookie rather than carrying the secret in every request.

## Add another app

Add an entry to `scripts/releases/projects.json` with a unique project key and GitHub environment. Supply its real Vercel team/project IDs, existing public domain, app folder, exact Node version, shared dependencies and command argument lists. Give it its own main-only GitHub environment, deployment token, automation-bypass secret and Vercel production variables.

The existing workflow then runs the same release steps for the new entry. There is no need to copy deployment jobs. Tests use two independent project configurations to check this reuse; they do not create a second production project.

Start with an existing service that already has a production alias, so the runner can record its previous deployment for recovery. Creating a brand-new service is a separate approved task. Its quality commands must include the app's required checks. Its `verify` command must test the deployed app against the real backend, read `PLAYWRIGHT_BASE_URL`, respect the verified address for authentication, and disable artifacts that could contain secrets. Each app gets its configured Node version; the release script checks that Vercel uses the same major version.

## When runs overlap

A newer PR run may cancel older PR checks. Production release jobs use `vercel-production-<key>` with `cancel-in-progress: false`, so a newer run cannot automatically interrupt a promotion. Different projects have separate locks, environments and statuses.

GitHub can replace waiting runs and does not guarantee their order. Before staging, and again just before promotion, the runner checks whether its commit is still current on main. Before promotion it also checks that the public site's deployment has not changed and rechecks the staged deployment's identity and readiness. An old run fails instead of replacing a newer release. The next run compares against the last successful release, so pending changes are still included.

## Time limits

| Operation                                             | Limit               |
| ----------------------------------------------------- | ------------------- |
| Wait for deployment readiness with `vercel inspect`   | Ten minutes         |
| Wait for the public domain to point to the deployment | Up to thirty checks |
| Each metadata API request                             | Thirty seconds      |
| Each CLI command                                      | Fifteen minutes     |
| Promotion command                                     | Five minutes        |
| Whole release job                                     | Forty minutes       |

A timeout fails the release. An authentication or identity mismatch is not retried. If the platform API is unavailable, the release stops.

## Recover from a failure

If quality checks, the build, readiness checks, deployment identity checks or staged browser tests fail, the public domain stays on its previous deployment. Fix the cause and retry the failed jobs if the commit is still current on main. Otherwise, run the workflow on current main. A failed run may have uploaded a staged deployment; use its recorded ID to inspect it. Do not force-promote it or bypass the checks.

If a check fails after promotion, the public site may already be serving the new build. The job records the previous target and reports failure. It does not automatically roll back, because that could interfere with a newer release.

Disable the workflow to pause new releases, inspect the actual public-domain target and the failed step, and get the owner's approval for recovery. If a promotion times out or someone cancels it manually, check Vercel before retrying: the domain may already have changed.

For an approved rollback, find `previous` in the failed release record. Use Vercel's API or CLI to check that it belongs to this team and project and was a previously successful production release. Then run the pinned CLI from the workspace root:

```sh
# Set VERCEL_TOKEN securely in the operator's environment; never print it.
vercel rollback <verified-previous-deployment-id> --scope team_MZ10t1hz7YShThLCkaopqpe6 --yes
PLAYWRIGHT_BASE_URL=https://next-vercel-supabase-app.vercel.app pnpm --filter next-vercel-supabase-app test:smoke
```

Also check the deployment ID returned by `/v4/aliases/next-vercel-supabase-app.vercel.app?teamId=...`. A passing chapter catalogue smoke test alone does not identify which deployment is serving the domain. Record the restored ID, commit SHA and checks on the issue. Only restore a previously verified service.

[Vercel rollback](https://vercel.com/docs/instant-rollback) disables automatic domain assignment. This workflow explicitly promotes future staged production builds. Re-enable it after recovery and after the next current-main release has been authorised. Do not deliberately break the public app to test recovery.

## Why CI owns deployment

[Prebuilt staging](https://vercel.com/docs/cli/deploy#skip-domain) and [production promotion](https://vercel.com/docs/cli/promote) let CI test the exact release with Git deployments disabled. A preview would rebuild with production variables. [Native Deployment Checks](https://vercel.com/docs/deployment-checks) would need Git integration, authenticated deployment tests and separate status reporting.

## How to verify a release

Run `pnpm test:release:vercel`, `pnpm lint`, the Next `check` and `test:e2e` scripts, and actionlint for both workflows. The controlled simulations cover app selection and reuse, wrong deployment identities and URLs, old commits, competing deployment owners, staging/readiness/browser failures, production changes and alias failures. They check the release rules without changing production. Local browser tests check the assembled app. Hosted browser tests check its connection to the real backend.

A successful release ends with `status: verified` in its release artifact. Check that the recorded commit is the one intended for publication and that the public domain points to the recorded deployment ID. This result follows the production build, the protected deployment's live browser checks, promotion, and live checks on the public domain. A passing local build alone does not confirm deployment.
