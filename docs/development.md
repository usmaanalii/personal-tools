# Developing Personal Tools

[Install from the repository root](../README.md#run-locally), then choose checks for the part you changed. Commands below use the pinned `pnpm`. Enable the Corepack shims or prefix commands with `corepack`.

## Choose checks

| Scope         | Commands from the root                                                                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Prototype     | `pnpm test`, `pnpm typecheck`, `pnpm build`, `pnpm test:e2e`, `pnpm scan:design`                                                   |
| Next.js       | `pnpm check:next`, `pnpm --filter next-vercel-supabase-app test:e2e`                                                               |
| Workspace     | `pnpm test:all`, `pnpm typecheck:all`, `pnpm build:all`, `pnpm test:e2e:all`                                                       |
| Backend       | `pnpm test:functions`, `pnpm test:functions:api`, [Deno and database checks](../supabase/functions/README.md#tests)                |
| Combined site | [Install the API viewer](../supabase/functions/README.md#preview-the-api-reference), then `pnpm build:pages` and `pnpm test:pages` |
| Release rules | `pnpm test:release` or either half, `pnpm test:release:pages` or `pnpm test:release:vercel`. These use fixtures and do not deploy. |

Workspace commands run the corresponding script wherever it exists. `test:all` includes Edge Functions. `typecheck:all` includes app tooling, browser tests and Storybook. Check each app's runtime requirements before running across workspaces.

Use Vitest for page behaviour and handlers. Reserve Playwright for production builds, direct navigation, refresh and browser behaviour. Each app's `test:smoke` uses an existing deployment and its real backend. [Test allocation](../AGENTS.md#test-allocation) explains how to choose.

## Pull request conventions

Use [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) for PR titles and their Codex session titles. Use the [PR template](../.github/pull_request_template.md) for descriptions.

### Titles

Use `type(scope): description (#issue)`. The issue suffix is optional. Use a lowercase imperative description without a final full stop. Aim for 72 characters; prefer a clear feature name over an obscure abbreviation.

- Type: `feat` (new user-facing capability), `fix` (bug correction), `refactor` (behaviour-preserving restructuring), `perf` (performance), `docs`, `test`, `style` (code formatting), `ci`, `build`, `chore` or `revert`. Use `!` for a breaking change and explain the migration in the description.
- Scope: use the feature label slug without `feature:`. Drop the common `quran-` prefix when the remaining name is unambiguous; retain version suffixes. Join multiple directly affected features with `+` in issue label order, or alphabetical order for work without an issue. Include the full feature labels or names in the description. For work with no matching label, use the affected app, prototype or shared area (for example `workset`, `design-system`, `pages` or `repo`). Do not create a label just to name a PR.
- For issue-led work, read the issue title and feature labels, and check the PR diff for scope. For chat-led work, use the agreed scope and changed files. Do not include features solely because they were smoke-tested.
- Add `(#123)` for the primary associated issue. List additional issues and related PRs in the description. Omit the suffix for work without an issue; do not use a related PR number as an issue number.
- Automated Dependabot PRs keep their native titles and descriptions.

| Scenario          | Title                                                               |
| ----------------- | ------------------------------------------------------------------- |
| Issue-led         | `feat(vocabulary): add optional review choices (#306)`              |
| Multiple features | `feat(questions-recall-v2+vocabulary): standardise review controls` |
| Chat-led          | `feat(hifz): simplify the revision planner`                         |
| Shared area       | `ci(pages): reduce deployment time`                                 |

### Codex session titles

Use the PR title format above for Codex sessions, including work that starts from chat without an issue.

1. Before planning or implementation, read the issue title and labels if present. For QA-only work use `test(scope): verify outcome (#issue)`, omitting the issue suffix if none exists. For implementation, reuse the exact title of an existing PR for this work; otherwise derive a title from the intended type, affected features and primary issue.
2. Use the native session-title tool or supported equivalent for the current session. Preserve a title the user explicitly chose. If the tool is unavailable or refuses a rename, suggest the title once and continue; do not edit session storage or rename other sessions.
3. If the agreed scope changes, update the generated session title. When creating or updating its PR, use the same canonical title, including the issue suffix. For continuation in a fresh session, reuse the current PR title. Update the current session if the authorised PR title changes.
4. Read back the saved title when the tool supports it. Recheck at handoff and report any mismatch or host truncation. Leave explicitly named sessions unchanged.

### Descriptions

1. Read the current base-to-head diff, related issues and existing PR description when updating.
2. Use the [template](../.github/pull_request_template.md). List full feature names or labels and references when applicable. Use `Refs #123` for partial work; use `Closes #123` only when all acceptance criteria are met and the merge should close the issue. Record related PRs separately.
3. Limit core description prose to 250 words, including summary, changes, verification and manual QA. Use one or two summary sentences and up to five concise bullets each for changes and verification. State key results, the tested revision and pending checks. For user-facing work provide the verified preview, essential steps and expected results. Images, design artefacts, recordings and the captions, design rationale or user journeys directly explaining them are exempt; keep this text next to its visual and avoid using the exception for unrelated detail.
4. Apply the pinned `humanizer` skill and personal notes. Use plain UK English, consistent technical terms and short sentences. Keep descriptions technical and proportionate to the change.
5. Move detailed implementation decisions, investigations, progress updates, historical verification and extended QA to labelled PR comments. Link to the relevant comments from the description. Keep the description current; put long-running trackers in a linked comment if they exceed the limit and preserve every acceptance checkbox and its state. Do not delete evidence, revision links, limitations, dependencies or unresolved decisions. Verify new comments and their links before shortening an existing description. Remove unused template sections and placeholders. Recheck the PR head and description before updating to avoid overwriting concurrent work.

## Verify a protected Prototype preview

After each approved Prototype push, get `PR_NUMBER` and the full `PR_SHA` from GitHub. Use a clean, reviewed `main` checkout with Node 24 for both steps. Keep PR code, install scripts and untrusted dependencies away from the credential. Install workspace dependencies and [Chromium](../apps/prototype/README.md#tests) before the authenticated step.

### Discover the deployment without the secret

```sh
env -u VERCEL_AUTOMATION_BYPASS_SECRET node --use-env-proxy scripts/preview-access/inspect.mjs "$PR_NUMBER" "$PR_SHA"
```

[Discovery](../scripts/preview-access/inspect.mjs) checks public GitHub records for a trusted same-repository PR targeting `main`, the exact head, Vercel’s bot, team, project and successful Preview deployment. It retries pending builds up to five times at 30-second intervals. A merged PR can still have a retained deployment. Stop on missing records, API failures or a mismatch.

### Have the owner verify and manually replace the hostname

The scripts never request or apply changes to Cloud settings. Keep [Vercel Authentication](https://vercel.com/usyyys-projects/personal-tools-preview/settings/deployment-protection) enabled.

1. Show the owner the PR, full SHA, `dashboard`, `githubDeploymentId` and `hostname`. GitHub reports the dashboard link and deployment URL separately. The owner must open the dashboard, confirm a **Ready Preview** for `usyyys-projects/personal-tools-preview` at that SHA and check that **Visit** goes to the exact reported hostname. Stop if this cannot be confirmed. Keep the reviewed dashboard URL, GitHub deployment ID and Visit hostname alone as `DASHBOARD`, `DEPLOYMENT_ID` and `VISIT_HOST`. Never overwrite these with a later lookup.
2. Codex checks the running task’s `environment_status`. If the personal HTTP secret is ready for that hostname alone, reuse it. Otherwise finish earlier checks and retire tasks with the previous binding. Each task retains its own settings.
3. The owner edits `personal-tools` in [Settings → Codex Cloud](https://learn.chatgpt.com/docs/environments/cloud-environments) under **HTTP secrets → Manage**. Use `VERCEL_AUTOMATION_BYPASS_SECRET` as a personal network secret. Supply only the preview project’s [automation bypass](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation) through **Personal vault** on first setup. Reuse that value. Replace **Allowed domains** with the single reviewed hostname. Never append a host, use a wildcard or branch alias, or reuse Next.js credentials. General network access is separate.
4. After editing, save and republish the environment and start a fresh task. Keep the reviewed values from step 1. Remove the binding to revoke access.

### Run the authenticated check

Immediately before each run, Codex calls `environment_status` for the running task. Pass a JSON snapshot as `CLOUD_STATUS` on stdin. Retain `environment_id`, `spec_revision`, `observed_spec_revision`, `observations_current`, `network_policy.state` and each secret’s `name`, `state` and `target` in their original structure. Add `capturedAt` as Unix milliseconds when making the status call. Exclude all values and vault references. Never refresh the timestamp on an old response.

The [browser check](../scripts/preview-access/browser.mjs) compares the reviewed records with a new GitHub lookup. It requires the current task ID, matching revisions, enforced policy and exactly one ready binding for the reviewed hostname. It rejects snapshots older than 60 seconds. Fetch status again on expiry. Repeat manual review if the head or deployment changes. These checks catch accidental reuse. The script cannot authenticate the supplied snapshot or prove owner approval. Cloud’s proxy enforces the actual destination restriction.

For other tools replace the top-level path and accessible heading. The homepage link must include the heading.

```sh
printf '%s\n' "$CLOUD_STATUS" | node --use-env-proxy scripts/preview-access/protected.smoke.mjs \
  "$PR_NUMBER" "$PR_SHA" "$DASHBOARD" "$DEPLOYMENT_ID" "$VISIT_HOST" /hifdh-companion/ 'Hifdh Companion'
```

The proxy substitutes the placeholder on HTTPS port 443 for one cookie request with redirects disabled. Playwright uses the scoped cookie for navigation. Keep debugging, traces and recordings off. Never put the secret in a URL, a global header, a file, a direct Cloud variable or `VITE_*`.

Expect a separate anonymous request to redirect to Vercel SSO. The authenticated homepage must show the tool link. Look for direct-load and refresh passes at 390 × 844 and 1366 × 900. The check verifies the heading, URL and horizontal fit. Report the execution environment and revision. If authentication fails, recheck the exact host, proxy and vault binding without printing headers.

Check [shared Supabase QA](../apps/prototype/README.md#shared-supabase-qa-project) separately on the registered branch origin while the PR is open. The deployment URL can load the UI while the QA Reader denies that origin. Never widen the QA allowlist for this check.

### When Chromium rejects the Codex Cloud proxy certificate

If Node reaches the preview but Chromium fails at `page.goto` with `net::ERR_CERT_AUTHORITY_INVALID`, retry from the same trusted checkout. Chromium on Linux can use a separate NSS trust store. The example below imports the Cloud proxy CA into both NSS locations under a temporary home. The subshell keeps the change local to this run and removes the temporary home on exit.

Use the same verified PR, route and heading. Check that `certutil` and the Cloud CA file below are available. If Chromium was installed elsewhere, set `PLAYWRIGHT_BROWSERS_PATH` to its absolute cache directory before changing `HOME`. Keep TLS verification enabled and leave the system and user trust stores unchanged.

```sh
(
  set -eu
  ca=/usr/local/share/ca-certificates/environment-proxy-ca.crt
  export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-/workspace/.onboarding/playwright}"
  profile=$(mktemp -d)
  trap 'rm -rf -- "$profile"' EXIT
  export HOME="$profile" XDG_DATA_HOME="$profile/.local/share"

  for db in "$HOME/.pki/nssdb" "$XDG_DATA_HOME/pki/nssdb"; do
    mkdir -p "$db"
    certutil -N --empty-password -d "sql:$db"
    certutil -A -d "sql:$db" -n 'Cloud environment proxy' -t 'C,,' -i "$ca"
  done

  printf '%s\n' "$CLOUD_STATUS" | node --use-env-proxy scripts/preview-access/protected.smoke.mjs \
    "$PR_NUMBER" "$PR_SHA" "$DASHBOARD" "$DEPLOYMENT_ID" "$VISIT_HOST" /hifdh-companion/ 'Hifdh Companion'
)
```

## Module and spec placement

Start with a change a caller can observe. Find the closest existing case and follow its public call to the code that makes that decision. Keep a small capability together. Give it a directory when its parts change together and have a name callers recognise.

| What changes?                  | Implementation                                                                                                                                                                                        | Where to prove it                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What a learner sees or can do  | The [owning route](application-architecture.md#prototype-route-structure) in `apps/prototype/`                                                                                                        | A nearby Vitest spec using the real page and MSW. Add a short Playwright journey only for a distinct browser risk.                                                                                                                                                                                                                                                         |
| What an HTTP caller receives   | The function in `supabase/functions/<function>/`. Keep shared wire schemas in [API contracts](../packages/api-contracts/README.md).                                                                   | `<function>/tests/<capability>.test.ts` through the handler. Compare [Mushaf page layout](../supabase/functions/mushaf-reader/tests/page-layout.test.ts) with [Mushaf reads](../supabase/functions/mushaf-reader/tests/read.test.ts) to distinguish data invariants from HTTP outcomes.                                                                                    |
| How a source becomes a bundle  | Reader owns [pinned inputs](../supabase/functions/quran-reader/assets/data/) and [offline scripts](../supabase/functions/quran-reader/assets/scripts/quran-data/). Keep format rules with the source. | [Prototype infrastructure](../apps/prototype/tests/infrastructure/) runs offline checks. Morphology separates [segment import](../apps/prototype/tests/infrastructure/morphology-import.test.ts), [generation](../apps/prototype/tests/infrastructure/morphology-generation.test.ts) and [packaging](../apps/prototype/tests/infrastructure/morphology-packaging.test.ts). |
| How a bundle answers a request | The function's bundled reader validates files and owns caching. Composition chooses the requested sources.                                                                                            | Pair [Lane article reads](../supabase/functions/quran-reader/tests/lane-bundled-data.test.ts) with [recovery](../supabase/functions/quran-reader/tests/lane-reader-recovery.test.ts). Use a fresh reader to distinguish a new load from a cache hit.                                                                                                                       |

**Extend or split.** Extend the existing module when the caller and failure policy stay the same. Separate a responsibility when it has its own inputs, failure modes or change history. Keep private steps together when callers would otherwise need to coordinate them. For example, [importCorpus](../supabase/functions/quran-reader/assets/scripts/quran-data/corpus.ts) hides transliteration and segment grouping behind one call.

**Share or consolidate.** When two paths implement the same rule, give it one owner. [Lane page summaries and items](../supabase/functions/quran-reader/dictionary-pages.ts) serve both [standalone collections](../supabase/functions/quran-reader/dictionary-http.ts) and [word occurrences](../supabase/functions/quran-reader/word-occurrence.ts). The callers choose the fallback match. Word occurrences also bind the cursor to the word and lookup. [The partial-page case](../supabase/functions/quran-reader/tests/dictionary.test.ts) checks both paths. Keep distinct assertions when the same input can produce different outcomes. Map each risk to a surviving assertion before removing a duplicate.

### Adding a Reader dictionary

1. Check [rights and alignment](architecture/quran-resource-sources.md) before importing. Pin the source and record attribution, mapping decisions and publication limits. Test exact Arabic, ordered matches, incomplete inputs and deterministic output. Reuse [inventory and coverage](../supabase/functions/quran-reader/assets/scripts/quran-data/lexicon.py) only when the keys mean the same thing.
2. Follow [script ownership](scripts.md) for the build command and [Reader packaging](../supabase/functions/quran-reader/README.md#build-and-test-reader-independently) for release files. Check the static file selection in [Supabase configuration](../supabase/config.toml). Keep audit reports and restricted data out of browser assets.
3. Wire only the [reads the feature needs](../supabase/functions/quran-reader/README.md#compose-reader-sources) in [Reader setup](../supabase/functions/quran-reader/index.ts). Verse hints use an index. Article reads need pages. Keep provider parsing and retry rules behind these interfaces. Check [source outcomes](architecture/reader-sources.md#dictionary-reads) for missing data, partial failures and cancellation.
4. For a new HTTP operation, check [endpoint ownership](database/ownership.md) and follow [the API change steps](../supabase/functions/README.md#change-an-operation). Update [routes](../supabase/functions/quran-reader/routes.ts) and dispatch together. The [dictionary handler](../supabase/functions/quran-reader/dictionary-http.ts) currently treats the second path as Mufradat. Make each path explicit before adding a third. Use [local HTTP tests](../supabase/functions/README.md#tests) for real gateway or access rules and handler tests for detailed provider outcomes.
5. For word enrichment, check [composition](../supabase/functions/quran-reader/word-composition.ts), occurrence binding and the consuming page separately. [Dictionary lookups](../packages/api-contracts/src/dictionary-lookups.ts) can contain a lemma alone or the same root with different lemmas. For a root-only source, decide how to handle missing roots and repeated roots before assigning lookup positions. Test that a continuation still selects the intended occurrence and source.
6. For an account-only dictionary, verify an inline entry on the deployed reader as the owner. Switch to another account and confirm the previous entry disappears. Check that guests can still use any public scan without requesting private text.

### Checking placement

Compare full case names and parameter rows before and after a move. Account for intentional suite or title changes. Vitest's static listing can omit cases registered through fixtures. Collect the affected files at runtime from the repository root.

```sh
pnpm --filter edge-functions exec vitest list --staticParse=false quran-reader/tests/mufradat.test.ts
pnpm --filter prototype exec vitest list --staticParse=false --configLoader runner lane-import.test.ts mufradat-import.test.ts
```

Replace the example filters with the affected specs. Run the [affected suites](#choose-checks) and check [CI selection](../.github/workflows/README.md) if ownership paths change. Use `node --test scripts/prototype-e2e/verification-inputs.test.mjs` for selection changes.

## Test maintenance

**Large specs and moves.** Review specs over 500 lines for distinct behaviours that can live in named files under the same owner. Keep cases together when splitting would obscure the contract or duplicate expensive setup. Put shared factories, request or render setup and cleanup in the owning area's `test-utils/`. Keep scenario inputs and assertions in the spec. Compare Vitest discovery before and after a move.

**Generated fixtures.** Build each bundle once per file for read-only cases with identical inputs. Give each case a fresh reader. Use [the offline bundle fixture](../apps/prototype/tests/infrastructure/test-utils/reader-bundle.ts) for generated files and [Mufradat lookup](../supabase/functions/quran-reader/tests/mufradat.test.ts) for request tests. Prepare the bundle in the lookup suite's setup so generation stays outside the request timeout. Put generation and use inside the same `try/finally` so failed builds also remove temporary files.

Use separate outputs for changed mappings, altered files, independent reproducibility checks and tests of the build command itself. The [Lane importer cases](../apps/prototype/tests/infrastructure/lane-import.test.ts) share reads of reviewed data, keep expanded data separate and run independent imports to compare manifests.

If a test that builds dictionary or morphology fixtures fails during concurrent verification, rerun the failing case alone on both the baseline and the changed revision. Record both results before deciding whether the change introduced a regression.

**Baseline reviews.** When an issue requires a test-by-test review, record it on the issue before editing implementation files. For each test and parameterised input in scope, give the file and line, setup, action and what the assertions prove. Link final verification to the committed revision.

## Before committing

Run `pnpm hooks:install` once per checkout. Check `git config --local --get core.hooksPath` returns `.githooks`. The [hook](../.githooks/pre-commit) rejects partially staged files, checks staged Python with Ruff and stages Biome formatting. Review the whole repository before pushing.

```sh
pnpm lint
pnpm format:check
```

Leave a blank line between sibling JSX elements, fragments and expressions, including conditional and mapped children. Keep the first and last child next to the parent tags. Put a comment directly above the child it describes, with the blank line before the comment. Biome leaves mixed text, literal and explicit spaces, and the contents of `<pre>` and `<textarea>` out of this spacing rule.

Run `pnpm lint:fix` to format the workspace and apply safe lint fixes. Formatting first expands compact JSX so the rule can insert blank lines. The hook runs the formatter and spacing fix on staged files. Review the diff. For formatting alone, run `pnpm exec biome format --write <path>`. Run `node --test scripts/biome/*.test.mjs` to check the rule against the installed Biome version.

Set `"resolutionKind": "config"` for local Biome plugins in the root `biome.json`. This ensures that the Next.js app’s inherited configuration resolves plugin paths relative to the root configuration.

For Python, install the pinned Ruff in a root virtual environment the hook can find.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-lint.txt
python -m ruff check .
python -m ruff format --check .
```

Use `python -m ruff format <path>` to apply formatting and `python -m ruff check --fix <path>` to apply safe lint fixes. Review and stage those edits before committing.

## Keep documentation current

The author updates the instructions a reader will follow in the same change as the work. During review, start from the changed files and check the corresponding guide.

| When you change                                        | Update and verify                                                                                                                                                                                                                                           |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A route, behaviour, flag or environment variable       | Update the app README or its linked feature guide and any example environment file. Check defaults against the code and try the documented path. Add a new public entry to [Quick access](../README.md#quick-access) only after verifying the deployed URL. |
| A command, runtime, release step or recovery procedure | Check the owning manifest, workflow and app guide. Run local commands from the stated directory. Check production steps against the release workflow and approved run evidence.                                                                             |
| An API or database object                              | [Update the OpenAPI operation and run its tests](../supabase/functions/README.md#change-an-operation) or [regenerate the database reference and image](database/README.md#regenerate-the-reference). Edit the source of generated output.                   |
| A component, token or content source                   | Update the [stories](component-development.md#stories), [adoption inventory](style-guide/adoption.md) or [source record](architecture/quran-resource-sources.md) that explains the change. Check examples, attribution and permissions.                     |

Start a guide with the task and expected result. Keep common steps on the entry page. Give a long procedure with a different audience its own linked page. Keep each fact in one place and link to it from other guides.

Before handover, search for the old name, path or command with `git grep -n -F 'old text' -- '*.md' '*.mdx'`. Follow changed links and heading anchors in both directions. Remove superseded steps. Keep dated decisions and verification evidence separate from current instructions. In the handover, name the guide and checks, flag anything unverified, or explain why readers need no update.
