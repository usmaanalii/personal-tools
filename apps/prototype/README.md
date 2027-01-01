# Prototype

Run the Quran reading and study tools locally or add a route to the static site. Each route has its own HTML entry so direct links and refresh work on GitHub Pages.

The Vercel preview build also mounts [Workset](../workset/README.md#vercel-preview) at `/workset/` when its two branch-specific settings are present. This standalone app has a separate Supabase login. The Pages build stays unchanged.

The stacked `feat/274-workset-v3` preview runs the Workset tests and mounts a synthetic, local-only build at the same path on its own origin. It needs no Workset settings or sign-in redirect.

## Mobile guides

To save the whole collection on iPhone, open [Prototype home](https://usmaanalii.github.io/personal-tools/) in Safari and choose **Share → Add to Home Screen**. Look for the green and gold icon beside **Prototypes**. To save just one tool with its own icon, open that tool first.

| Walkthrough                                                                                                                                             | Try it on your phone                                | Developer reference                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------- |
| [Profile](profile/README.md)                                                                                                                            | Set your reading layout and study defaults.         | [Preferences](../../docs/prototype/accounts.md#reading-preference)      |
| <img src="src/app/logos/page.svg" width="22" height="22" alt="" align="absmiddle"> [Mushaf Reader](mushaf-reader/README.md)                             | Read a printed page and identify a word.            | [Page assets](../../docs/prototype/mushaf.md)                           |
| <img src="src/app/logos/vocabulary.svg" width="22" height="22" alt="" align="absmiddle"> [Quran Vocabulary Tracker](quran-vocabulary-tracker/README.md) | Look up a word and review saved vocabulary.         | [Learning](../../docs/prototype/vocabulary.md)                          |
| <img src="src/app/logos/companion.svg" width="22" height="22" alt="" align="absmiddle"> [Hifdh Companion](hifdh-companion/README.md)                    | Compare passages and practise flagged pages.        | [Offline setup](hifdh-companion/README.md#prepare-a-passage)            |
| <img src="src/app/logos/recitation.svg" width="22" height="22" alt="" align="absmiddle"> [Hifz Revision Planner](hifz-revision-planner/README.md)       | Schedule a passage and record a reading.            | [Scheduling](../../docs/prototype/recitation.md)                        |
| <img src="src/app/logos/listening.svg" width="22" height="22" alt="" align="absmiddle"> [Recitation Library](recitation-library/README.md)              | Find recordings by aayah, words or reciter.         | [Import a Voice Memo](recitation-library/README.md#import-a-voice-memo) |
| <img src="src/app/logos/library.svg" width="22" height="22" alt="" align="absmiddle"> [Quran Questions & Recall](quran-questions-recall/README.md)      | Save questions, practise recall and track mistakes. | [Storage and behaviour](quran-questions-recall/reference.md)            |

## Opening a tool

1. Tap a tool or open its direct link. On slower connections, you’ll see the green and gold Prototypes icon above a moving line. With reduced motion or forced colours, **Opening…** replaces the line.
2. The tool appears as soon as it’s ready. If you sign in from a tool, you can see the same screen on the way back.

<img src="screenshots/opening.png" width="195" alt="Prototypes icon and loading indicator centred on the screen.">
<img src="screenshots/opening-reduced.png" width="195" alt="The same icon with Opening… underneath and no animation.">

## If a tool stops working

Look for the tool’s name and logo. **Try again** has keyboard focus. In Hifdh Companion and Tilawa Lab, it sits at the bottom where you normally start reciting.

1. To keep a record before you reload, tap **Copy diagnostics**. This works offline. **Diagnostics copied** means you can paste the summary into a message or a new support session. The short reference alone cannot retrieve a report.
2. If your browser blocks copying, select all the text in the box below the button and choose **Copy**.
3. Check your connection and tap **Try again** to reload the page. **Back to tools** opens the directory. Reloading or leaving the page clears the local report.

Prototype sends no diagnostics. The summary includes the tool name, time, operation, reason, environment, build and a random reference. Review it before sharing. See [how failure reports work](../../docs/application-architecture.md#prototype-failure-recovery).

<img src="screenshots/tool-recovery.png" width="260" alt="Recitation Library is unavailable. Try again has focus above Back to tools and the local reference.">
<img src="screenshots/tool-recovery-manual.png" width="260" alt="Hifz Revision Planner shows selectable text below Copy diagnostics when the browser blocks copying.">

## Technology investigations

[Quran Word Sources](quran/README.md) compares grammar and dictionary entries for one word with translations and tafsir for its aayah. See [source selection and formatting](../../docs/prototype/reader.md).

[Recitation Trial](recitation-trial/README.md) lets you choose, drop or paste one local Voice Memo and check suggested passages. See [offline setup](recitation-trial/README.md#prepare-offline).

[DigitalKhatt](digitalkhatt/README.md) compares fixed Mushaf lines with text that reflows as you zoom. See the [design decision](digitalkhatt/design-history/page-resizing/decision.md).

[Tilawa Lab](tilawa-lab/README.md) reveals the Mushaf as you recite from memory. Recordings stay in this browser. Mistake checks are optional and experimental.

[Quran.com Explorer](quran-com-content-explorer/README.md) lets you compare translations and inspect the [API responses](../../docs/architecture/edge-function-contracts.md#qurancom-content-explorer).

[QUL Explorer](qul-resource-browser/README.md) shows Arabic and English resources for a word you select on a Mushaf page. See [local exports](qul-resource-browser/README.md#local-exports).

[Quran Word & Root Coverage](quran-word-root-coverage/README.md) compares dictionary matches for an Arabic word or root. See [source data](../../docs/prototype/reader.md#quran-word--root-coverage).

## Platform experiments

Platform experiments test how we build and host tools. You can try the [Next.js connection lab](../next-vercel-supabase-app/README.md) as a guest.

1. On [Prototype home](https://usmaanalii.github.io/personal-tools/), scroll to **Platform experiments** and choose **Next.js connection lab**. The lab opens on Vercel.
2. Select **Check connection**. The Next.js server requests chapters from Supabase. Look for **Al-Fatihah** with **7 verses** in the chapter list.

## Developer resources

On [Prototype home](https://usmaanalii.github.io/personal-tools/), scroll past **Platform experiments** to **Developer resources**.

- In [Storybook](https://usmaanalii.github.io/personal-tools/storybook/), tap **Open navigation menu** to browse the **Stories** list for components, themes and design decisions.
- In [API documentation](https://usmaanalii.github.io/personal-tools/api-docs/), tap **Open Menu** and then **Open Search**. Enter **Read a numbered Mushaf page** and select the result to see the request and response.

![Next.js connection lab under Platform experiments, followed by Storybook and API documentation under Developer resources](screenshots/platform-experiments.png)

## Development

Use Node 24, Python 3 and `unzip`. Follow the [workspace setup](../../README.md#run-locally) and run commands from the repository root.

For live data or sign-in, copy [`.env.example`](.env.example) to `apps/prototype/.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the same project. All `VITE_*` values reach the browser. Never use a secret or service-role key. Allow the local origin in the [Reader function](../../supabase/functions/quran-reader/README.md#configuration). Without valid configuration the reader reports an error.

```sh
pnpm dev
```

Open [the local directory](http://localhost:5173/personal-tools/) on Vite's default port. Prototype routes use the `/personal-tools/` prefix. The lab link always opens Vercel. To run the lab locally, follow the [Next.js setup](../next-vercel-supabase-app/README.md#run-locally).

When a mobile journey changes, repeat it on the current build and update the route README and affected screenshots together. Use a 390 × 844 touch viewport and sample data. Check the labels, result and image descriptions. Keep screenshots in the route’s `screenshots/` folder and add new guides to the table above.

## Quran API setup

Use the [Reader and Learning clients](../../docs/prototype/reader.md#call-the-api) for public content and private learning. For server configuration, see [Reader credentials](../../supabase/functions/quran-reader/README.md#production-access) and [Learning storage and feature flag](../../docs/architecture/quran-vocabulary-identities.md#local-and-hosted-setup).

## Quran Word Sources sign-in

The shared page menu opens `sign-in/` or `profile/`. Google and email return through `quran-translation-grammar/`. [Configure callbacks and test sessions](../../docs/prototype/accounts.md).

### Email sign-in links

[Set up the shared email provider](../../docs/prototype/accounts.md#email-sign-in-links). Open the link in the browser that requested it.

### Account deletion

[Enable and verify deletion](../../docs/prototype/accounts.md#account-deletion) on an isolated test project. Only final confirmation can delete an account.

## Mushaf Reader

[Profile → Reading](../../docs/prototype/accounts.md#reading-preference) sets the default edition and reading layout independently. Mushaf Reader, Vocabulary Page view, both Explorers, Quran Questions & Recall and Hifz passage previews support Adaptive text. The defaults are QUL 1405H and Strict Mushaf. Both QUL editions use bundled page and font pairs. [Regenerate QUL assets](../../docs/prototype/mushaf.md#prepare-qul-pages) when the edition changes.

### Quran.com source

The [local preview](../../docs/prototype/mushaf.md#qurancom-source) serves page 1. The [hosted edition](../../docs/prototype/mushaf.md#enable-the-hosted-edition) needs the public policy pages and the numbered page service.

### Compose a Mushaf page

Use [MushafPage](../../docs/prototype/mushaf.md#compose-a-mushaf-page) to embed either edition with the correct font and line layout.

## Adding a prototype route

Use the [route structure guide](../../docs/application-architecture.md#prototype-route-structure) to decide which files belong together and when to share code. See [Reader and Vocabulary](../../docs/prototype/reader.md#shared-chapters-and-search) for an example.

1. Follow [Quran Word & Root Coverage](quran-word-root-coverage/). Add `<route>/index.html` loading `/src/main.tsx`, the page, fixtures and Vitest tests together. Register the HTML in [Vite](vite.config.ts) and check TypeScript and test discovery. Keep `<div id="root"></div>` empty so Vite can add the [shared opening screen](src/app/route-loading.html). It stays visible until React renders content. Browsers with the Navigation API also show it while waiting for the next tool’s HTML.
2. Add the lazy route in [app.tsx](src/app/app.tsx) and link it from [Prototype home](src/app/prototype-home.tsx). Use the shared layout and [action labels](../../packages/ui/README.md#icons-and-actions).
3. Register Tailwind sources in [the app stylesheet](src/app/styles.css) and [Storybook](../../packages/ui/.storybook/styles.css) for stories. Add the [catalogue entry](../../packages/ui/.storybook/prototypes) with `PrototypeStoryLink` and [component examples](../../docs/component-development.md#stories).
4. Check direct loading and refresh of `/personal-tools/<route>/` in the built site. When moving a route, compare generated CSS and story IDs against the previous build under the same conditions. Routing can pass with missing styles. Update the route table above.

## Tests

| Command                                 | What it checks                                                                                                                                                                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                             | Vitest page behaviour with MSW, client contracts and [static server checks](tests/infrastructure/). Filter by route with `pnpm --filter prototype test hifz-revision-planner`, for example.                                                        |
| `pnpm typecheck`                        | Browser code, scripts and Playwright. Use `pnpm typecheck:all` for shared stories and Next.js too.                                                                                                                                                 |
| `pnpm --filter prototype build:preview` | Local assets and notices. Use `pnpm build` for the standalone build with [publication checks](../../supabase/functions/quran-reader/assets/data/quran/README.md#publication-status).                                                               |
| `pnpm test:e2e`                         | [Desktop and mobile journeys](tests/prototypes/quran/) through a preview build on port 5173. Deno 2.9.6 runs the [local dictionary service](tests/infrastructure/serve-reader.mjs) on port 8000 with pinned data. Provider responses are fixtures. |
| `pnpm scan:design`                      | Run just the [rendered Impeccable scans](#rendered-impeccable-scans) against the same local preview.                                                                                                                                               |
| `pnpm scan:design:linux`                | [Scan a committed preview in Linux Chromium](#linux-scan-before-push) with Docker.                                                                                                                                                                 |

To inspect an existing build, run `pnpm --filter prototype serve:dist` on port 5173 or `pnpm --filter prototype serve:catalogue` on port 5174. Both use the [shared Pages preview server](../../docs/scripts.md#local-builds-and-checks) under `/personal-tools/`.

Install Chromium with `pnpm --filter prototype exec playwright install --with-deps chromium`. Stop any server on the test ports. Run the [combined Pages checks](../../.github/workflows/README.md#combined-pages-artifact-and-storybook) separately because they share port 5173 and the app build directory. For fixture checks, build with `VITE_SUPABASE_URL=https://prototype.example` and `VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_fixture`. Never publish a fixture build.

### Rendered Impeccable scans

Each Prototype browser project runs its scan before the journeys. Desktop uses 1440 × 900 and mobile uses 390 × 844. Run `pnpm scan:design` from the repository root for both sizes without the journeys. It uses the same Chromium, Deno and free ports as `pnpm test:e2e`.

Impeccable opens each built page as a guest, including nested routes and both policies with sample contact details. It sees the initial view. Open menus, signed-in states and later steps still need journey checks.

After a successful Pages deployment, [Review live Impeccable findings](../../.github/workflows/pages-hosted.yml) runs alongside the required browser checks. It reads the same [page entries](page-entries.ts) as Vite and uses the published URL. To repeat the live scan from the repository root with Chromium installed, run

```sh
PLAYWRIGHT_BASE_URL=https://usmaanalii.github.io/personal-tools/ pnpm scan:design --config playwright.hosted-design.config.ts
```

Include the trailing slash. The command includes both policies by default. For a deployment without them, set `VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE` to an empty string. CI supplies the release setting.

The console and hosted job summary list **New** findings first. Review these on the rendered page. **Known** findings include the reason for keeping the design. The [reviewed exceptions](tests/infrastructure/design-scan.ts) match the route, viewport, rule, severity, selector and exact detector evidence. A changed measurement goes back to review. A warning can appear at one size or both, so compare the evidence as well as the count.

If a hosted typography warning doesn't reproduce locally, check the same route and viewport in Linux Chromium before dismissing it. System fonts can produce different line breaks at the same width.

Open the local Playwright report or look under `apps/prototype/test-results/` for `impeccable-<width>x<height>.json`. The hosted workflow saves both reports in the `impeccable-pages-<attempt>` artifact for seven days. Findings are advisory. A scanner failure skips the local journey scan with a warning, fails the standalone command and marks the hosted report incomplete.

The [source exceptions](.impeccable/config.json) cover [Vocabulary’s approved Geist interface](quran-vocabulary-tracker/design-history/quran-vocabulary-v2/decision.md) and the default black reported before Tailwind styles the Privacy and Terms headings. The rendered URLs still receive the full check.

#### Linux scan before push

Default pushes skip the Linux scan. Use `pnpm scan:design` for native checks. With hooks installed and a local Docker engine already running, opt in for one push with `IMPECCABLE_LINUX_SCAN=1 git push`. The [pre-push hook](../../.githooks/pre-push) checks the commit going to `main` when the [verification rules](../../scripts/release-shared/verification-inputs.mjs) select Prototype. It skips other branches and recognised documentation-only changes. Git waits for the report. New findings and incomplete scans both allow the push.

Run `pnpm scan:design:linux` to scan `HEAD` or pass a trusted commit, for example `pnpm scan:design:linux 77dd3a56`. Staged and unstaged edits stay out of the preview. The command prints **New** and **Known** findings at both sizes and exits non-zero if the scan cannot finish.

Docker downloads the browser image and locked dependencies on the first run. The preview builds and runs offline with sample settings and no host ports or checkout mounts. The scan uses the local Docker socket. If the default socket is missing on macOS, it can use a running Colima instance. Set `DOCKER_CONTEXT` to select a local engine explicitly.

Keep the hosted check for the published build. Fonts and available data can differ from the local preview.

## Deployment

Choose **GitHub Actions** as the Pages source. Set the two public Supabase values as repository variables. [Pages](../../.github/workflows/README.md#combined-pages-artifact-and-storybook) verifies the required backend changes before publishing Prototype, Storybook and the API reference together. Set `VITE_BASE_PATH=/` only for domain-root hosting. See [public policy settings](../../docs/prototype/accounts.md#privacy-policy-and-terms-of-use).

### Vercel PR previews

Open the Vercel preview on a pull request and choose a tool from the homepage. Share the branch URL with the tool path, such as `/mushaf-reader/?page=19`, to follow updates. Use the deployment URL to review a specific commit. GitHub Pages keeps its `/personal-tools/` prefix.

#### Review a Prototype PR

Use a draft PR by default when a Prototype change needs manual QA, including changes to layout, interactions or a user journey that depends on the backend. Check for an existing PR for this work first. Keep one branch per PR so the same link works on your phone and desktop. Aim for a reviewable preview within two minutes of a push. Sign in to Vercel on each review device.

Before updating an active PR, recheck its remote head. If another chat pushed, check whether the change is already present and test any remaining work against the new head.

1. Implement with TDD. Run the focused checks, review the full diff and complete the [pre-push checks](../../docs/development.md#before-committing). Show the changes and request approval to commit, push to the named branch and open a draft PR. Follow the [Git workflow](../../AGENTS.md#git-workflow) for updates too.
2. Push the approved branch and open the draft PR. Vercel can start a protected Prototype build on the first push, before the PR opens. GitHub Actions verifies the PR separately. Check the Vercel commit against the PR head. A branch URL can still show the previous successful build while an update is pending or has failed. Supabase QA access requires a trusted open PR and a Ready preview.
3. Once the preview is ready, [run the protected preview check](../../docs/development.md#verify-a-protected-prototype-preview). Open each affected tool from the homepage and refresh it. Use the PR diff and [test collections](../../.github/workflows/README.md#affected-prototype-tests) to identify the routes, including consumers of shared changes. Copy the actual paths onto the branch URL. For example, the `quran` collection opens at `/quran-translation-grammar/`.
4. Share verified direct links in the QA handover and the authorised PR description as soon as they work, even while CI runs. Include the short commit, prerequisites, phone and desktop actions, and expected results. Report **Preview ready** separately from **Checks pending**, **Failed** or **Passed**. If an affected journey needs an unavailable backend, mark that check as blocked. Keep private data out of shared URLs.
5. For feedback, repeat the focused checks and review, then push approved updates to the same branch. Verify the new commit at the same links. Record push time, Vercel readiness and the first successful route check in UTC for the first build and updates. Include queue time.
6. If the PR depends on a migration, [verify the production schema and migration history](../../.github/workflows/README.md#database-verification) before merging. Pages does not apply migrations. If the migration is missing, get explicit production approval and dry-run the reviewed migration in isolation before applying it. If the Supabase connector generates a different version, confirm the applied SQL matches the reviewed migration before reconciling the version. Verify migration history, existing records and access permissions before merging.
7. Before merging, confirm required CI, manual QA, review and merge approval for the current change. After merge, follow the [Pages release](../../.github/workflows/README.md) through publication and live verification.

#### One-time setup

1. In the intended Vercel team, run `vercel project create personal-tools-preview` to create a project without importing the repository. Keep the [Next.js project](../../.github/workflows/VERCEL_RELEASES.md) and its credentials separate. Set **Root Directory** to `apps/prototype`, include files outside that directory for workspace packages and data, and use Node 24 with Vite's `dist` output.
2. Set `ENABLE_EXPERIMENTAL_COREPACK=1` and `VITE_BASE_PATH=/` for Preview. These use the workspace pnpm version and serve assets from the domain root even on branches that predate `vercel.json`. Keep Vercel Authentication enabled. Leave production Supabase settings out of this project.
3. Leave **Settings → Build and Deployment → Ignored Build Step** on **Automatic**. A PR number may be unavailable on the first push. Non-main branches can consume build quota before a PR opens. Keep fork protection enabled. Check that [vercel.json](vercel.json) is on `main` before connecting Git. It disables automatic Git deployments from `main` and builds the app at `/`.
4. Connect `usmaanalii/personal-tools` under **Settings → Git**. Keep `main` as the production branch. To stop automatic previews, disconnect this project's Git integration.

Use Git for the first deployment. A [first CLI deployment](https://vercel.com/docs/projects/deploy-from-cli) can target Production. In the build log, check the actual Node version. The range in [package.json](package.json) allowed Node 26 on the first preview despite the project's Node 24 setting.

Check a Prototype PR after a push. Confirm the deployment is a Preview for the expected commit, open Mushaf Reader on page 19 and refresh. The same page should reopen. After another push, check that the branch URL serves the new commit.

The preview builds Prototype alone. Both **Developer resources** cards open the published versions on GitHub Pages. To review changes from the PR, use local Storybook or the [combined Pages build](../../.github/workflows/README.md#combined-pages-artifact-and-storybook).

#### Shared Supabase QA project

Set the [browser URL and publishable key](#development) for `personal-tools-qa` in the **Preview** environment of `personal-tools-preview` only. Rebuild after changing either value. Use synthetic data and disposable QA accounts. Never copy production credentials, sessions or data.

Use the stable branch link in the Vercel bot's **Ready** row. On the first build, wait for [Sync Supabase QA access](../../.github/workflows/README.md#supabase-qa-preview-access) to register that exact origin for the QA Reader and its [sign-in callback](../../docs/prototype/accounts.md#sign-in-and-callbacks). Vercel can report Ready before this finishes. A deployment-specific URL can load the UI without having backend access.

During a rebuild, the previous deployment can keep QA access at the same branch URL. Check the deployed commit before reviewing new changes. Closing or merging the PR removes the origin and callback.

Quran Vocabulary Tracker learning needs a separate [branch opt-in](../../docs/operations/vocabulary-previews.md#enable-one-preview). Keep it off unless the review needs account learning. Check the origin and the branch flag after closing the PR. Older flags without an ownership note need manual review.

Before reporting backend readiness, open `/quran-word-root-coverage/` on the branch URL. Under **Lookup**, choose **Word form**, search for `أظلم` and check for 17 Corpus occurrences starting at 2:20, word 11. Confirm the request goes to `bponobzvbmaxxawybiac.supabase.co`. Check sign-in separately when needed. A registered callback alone cannot enable an OAuth provider or mail delivery.

Google sign-in uses the **Personal Tools QA** web client in testing mode. Use the approved Google test account in the same browser where you opened the preview. The [QA Google client](https://console.cloud.google.com/auth/clients?project=personal-tools-qa) redirects only to `https://bponobzvbmaxxawybiac.supabase.co/auth/v1/callback`. Supabase then returns you to the PR. Keep the client secret in the QA Google provider settings. Never register individual PRs with Google.

On the first visit to a registered branch, the preview tries Google once without prompting. It uses the existing Google session and prior consent in that browser. A brief redirect is normal. If Google needs an account choice or consent, continue as a guest or choose **Sign in**. Use the same browser and branch link for updates. Signing out leaves you signed out. Opening `/sign-in/` first keeps that branch manual in the current browser.

To verify automatic Google sign-in, use a browser with prior Google consent and no previous visit to that branch. If Profile opens with an existing app session, report session reuse only.

To verify, open `/mushaf-reader/?page=19` on a newly registered branch. With prior consent, check that page 19 returns and **Profile** opens without a prompt. Refresh, sign out and revisit the branch. Expect guest access and no repeat attempt. In a browser without consent, check that page 19 remains usable and manual sign-in works. Confirm that Pages and deployment-specific URLs never start automatic sign-in.

Read the [Shared QA summary](../../.github/workflows/README.md#check-a-preview-against-shared-qa) for the exact PR head before reporting backend readiness. Share the verified tool link, commit, any partial or blocked journeys and the separate CI result. Google redirect checks stop before account selection. For login changes, sign in and confirm you return to the same branch with the expected QA account.

All previews share one QA backend. For stateful tests, use a separate disposable identity per PR where possible. Label synthetic records with the PR number, remove only those records after testing and sign out. Closing a PR removes its origin and callback. It does not clear saved data, revoke existing sessions or undo migrations.

Frontend pushes do not apply migrations or deploy functions. Use the [reviewed QA migration workflow](../../.github/workflows/README.md#deploy-one-reviewed-qa-migration) for a compatible schema change. Coordinate one QA backend revision at a time, record it with the preview commit and recheck dependent journeys. The bundled Reader lookup works without external translation credentials.

### Deployment smoke

Check an existing deployment against real services, including the trailing slash.

```sh
PLAYWRIGHT_BASE_URL=https://usmaanalii.github.io/personal-tools/ pnpm --filter prototype test:smoke
```

Expect four passes. Desktop and emulated mobile each check the guest Google sign-in offer and the live chapter catalogue, translation, word details and data notices. If Lane’s dictionary is unavailable for `2:2:2`, inspect the word response in the trace. HTTP 200 can still carry `temporarily_unavailable` for grammar and both dictionaries.

The [hosted comparison](../../.github/workflows/README.md#compare-hosted-checks) checks that both journeys ran on each device. The manual [E2E workflow](../../.github/workflows/e2e.yml) accepts the same URL as `deployment_url`. Local outputs are `pages-test-results/` and `smoke-test-results/` under this app. Each suite clears its own directory on startup.
