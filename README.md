# Personal Tools

## Quick access

- [Prototype index](https://usmaanalii.github.io/personal-tools/)
- [Prototype sign-in](https://usmaanalii.github.io/personal-tools/sign-in/)
- [Prototype profile](https://usmaanalii.github.io/personal-tools/profile/)
- [Prototype Privacy Policy](https://usmaanalii.github.io/personal-tools/privacy/)
- [Prototype Terms of Use](https://usmaanalii.github.io/personal-tools/terms/)
- [Quran reader](https://usmaanalii.github.io/personal-tools/quran/)
- [Recitation Book](https://usmaanalii.github.io/personal-tools/quran-hifz/)
- [Quran vocabulary reader (QA preview)](https://usmaanalii.github.io/personal-tools/quran-vocabulary/)
- [Browse Surahs](https://usmaanalii.github.io/personal-tools/quran-vocabulary/surahs/)
- [Learned vocabulary](https://usmaanalii.github.io/personal-tools/quran-vocabulary/library/)
- [Quran.com Mushaf legacy link](https://usmaanalii.github.io/personal-tools/quran-com-mushaf/)
- [Mushaf layout lab](https://usmaanalii.github.io/personal-tools/mushaf/)
- [Mushaf interaction lab](https://usmaanalii.github.io/personal-tools/mushaf-interaction/)
- [Quran word availability](https://usmaanalii.github.io/personal-tools/quran-word-availability/)
- [Qur’an data coverage](https://usmaanalii.github.io/personal-tools/quran-data-coverage/)
- [Supabase API demo](https://usmaanalii.github.io/personal-tools/supabase/)
- [Next.js connection lab](https://next-vercel-supabase-app.vercel.app)
- [Next.js sign-in](https://next-vercel-supabase-app.vercel.app/sign-in)
- [Next.js profile](https://next-vercel-supabase-app.vercel.app/profile)
- [Shared UI Storybook](https://usmaanalii.github.io/personal-tools/storybook/)
- [Design History · Revising from the Mushaf](https://usmaanalii.github.io/personal-tools/storybook/?path=/docs/design-history-study-library-experience--docs)
- [Design History · Quran vocabulary audit](https://usmaanalii.github.io/personal-tools/storybook/?path=/docs/design-history-vocabulary-word-targets--docs)
- [Edge Function API reference](https://usmaanalii.github.io/personal-tools/api-docs/)

A small monorepo for personal web app experiments.

The Prototype homepage, route-loading shells, Quran interface and two connection demos use the [shared light style guide](docs/style-guide/README.md) from `packages/design-tokens` and `packages/ui`. The [adoption inventory](docs/style-guide/adoption.md) records states, content exceptions and verification limits. The links above open the live sites. Local changes reach them only after an approved push and successful deployment. Production dark mode is planned for later; the catalogue demonstrates an alternate semantic mapping.

## Prototypes

The prototype app hosts a small collection of tools and experiments. Start at the [index page](https://usmaanalii.github.io/personal-tools/) to choose one.

The Quran word availability prototype uses captured verses to show whether each of the three sources has data for a word. [Design decision and verification](apps/prototype/quran-word-availability/word-availability-review.md)

The Mushaf layout lab offers Tarteel / QUL and Quran.com as reading sources. The published Quran.com edition covers all 604 pages. The legacy Quran.com link opens the same reader with that source selected. [Mushaf layout lab](https://usmaanalii.github.io/personal-tools/mushaf/) · [Local preview](apps/prototype/README.md#qurancom-source)

### Recitation Book prototype

Sign in to save a newly memorised page and its passage, or try recitation and practice in the sample ledger. [Local route, Storybook examples and checks](apps/prototype/README.md#recitation-book)

### Study Library prototype

Save private questions from QUL Mushaf passages and reopen them on their original page. The route is available in local builds. [Study Library setup and behaviour](apps/prototype/README.md#study-library)

### Quran reader

**Page:** [Open the Quran reader](https://usmaanalii.github.io/personal-tools/quran/)

A reading prototype designed for phones, with a wider layout on desktop.
The reader uses verse data to show source availability for Corpus, Lane and Mufradāt beneath selectable words. [Reader guide](apps/prototype/README.md#quran-api-setup)

The Prototype toolbars share the Quran reader’s browser session. Google and email-link sign-in return through the Quran reader route. [Prototype sign-in setup](apps/prototype/README.md#quran-reader-sign-in)

Issue #19 adds grammar analysis to word details through the existing verse API.
Release packaging records the published website/application-use grant and
preserves the original source notices. The release guard still rejects missing
permission evidence.
See [grammar sources and publication status](apps/prototype/data/quran/README.md).

The #20 implementation adds on-demand Lane dictionary reading through the
existing Supabase Quran function. Its initial reviewed mapping set covers eight
entries. Backend version 9 was deployed and verified before frontend publication.
See [dictionary sources and coverage](apps/prototype/data/lane/README.md).

The #21 implementation adds original Arabic Mufradāt entries through the
same Supabase function. It includes four inspected entries from OpenITI’s cleaned
JK edition. Backend version 10 includes the four entries; frontend publication
follows the approved push through Pages.
See [edition review, licence and mappings](apps/prototype/data/mufradat/README.md).

- Search for a chapter by name or English meaning.
- In the Search view, enter a chapter and verse reference such as `1:3`, or search Arabic text and English translations across the chapters available in the reader.
- Open a chapter to read Arabic text with an English translation.
- Tap an Arabic word for its English meaning and transliteration, then move between words in the verse.
- Bookmark an ayah and find it again in My bookmarks.
- Switch between Read, Chapters and Bookmarks in the reader navigation.

The reader loads Quran Foundation content through a Supabase Edge Function. It loads verses in pages, credits the translation source, and lets you retry failed requests. Production access provides a catalogue of 114 chapters. The pre-live environment provides Al-Fatihah and Al-Baqarah. Frontend changes are published by the Pages workflow after a push to `main`. Audio playback and reading progress are not connected yet. See the [Prototype setup](apps/prototype/README.md#quran-api-setup) and [function setup](supabase/functions/quran-reader/README.md).

## Shared API contracts

[`packages/api-contracts`](packages/api-contracts/README.md) holds the Zod schemas and inferred types shared by both frontends and the Edge Functions. They are safe to use in browser code. Fetch adapters check responses against these schemas, while the Quran backend adapter handles provider-specific data formats. No code generation is needed.

[`packages/auth`](packages/auth/src/index.ts) owns the shared identity and session contract. Prototype manages its browser session through its Supabase adapter. The Next.js server verifies sessions and manages credential cookies before passing the shared identity to its account controls.

The reader uses the `quran-reader/v3` contracts. The Pages workflow verifies the backend before publishing the frontend. The function also serves the v2 and legacy routes for existing consumers. See [release order](supabase/functions/quran-reader/README.md#quran-reader-v3).

## Test strategy

Use Vitest to test detailed page and handler behaviour. Run the real application code and supply fake HTTP responses only where needed. Use Playwright for short journeys through a production build and for browser behaviour such as direct routing, refresh and layout. Repeat an assertion across the suites only when the browser test catches a separate integration risk.

Edge Function tests run in the `edge-functions` workspace and live in each function’s `tests/` directory. Run `pnpm test:functions` or `pnpm --filter edge-functions test:coverage`; see [backend test ownership and setup](supabase/functions/README.md).

Both apps have a `test:smoke` command that opens an existing deployment using `PLAYWRIGHT_BASE_URL` and calls its real backend. Local checks use HTTP fixtures; the Prototype dictionary journey also runs the real local Deno entry point with pinned data. These checks cannot confirm the hosted service works. Each app README explains the commands and what they check.

Run `pnpm test:release` from the repository root to check both release policies without deploying. Run `pnpm test:release:pages` or `pnpm test:release:vercel` to match the corresponding CI job. These suites cover release selection, publication gates, credential handling and failure reporting. HTTP fixtures reject unhandled requests.

## Local setup

Use Node 24 LTS for Prototype tests and the Pages build; the separate Next.js app uses Node 22 LTS (see `.nvmrc`). Node 22 support ends on 30 April 2027; plan its replacement with the Vercel project setting and release guard together. See the [Node.js release schedule](https://github.com/nodejs/Release#release-schedule). Use Corepack to select the pnpm version pinned in `package.json`, then install dependencies:

```sh
corepack pnpm install
corepack pnpm hooks:install
```

Run `corepack pnpm hooks:install` once per checkout. The commands below use `pnpm`; enable Corepack's shims or prefix them with `corepack` to ensure they use the pinned version. The pre-commit hook checks staged Python files with Ruff and formats staged files supported by Biome. It stages Biome's edits before Git creates the commit. The hook rejects partially staged files so its checks and formatting use the same content as the commit.

For Python changes, install the pinned Ruff version in a virtual environment. The hook can find `.venv` at the repository root.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-lint.txt
python -m ruff check .
python -m ruff format --check .
```

Use `python -m ruff format <path>` to apply formatting and `python -m ruff check --fix <path>` to apply safe lint fixes. Review and stage those edits before committing.

Run Prototype locally:

```sh
pnpm dev
```

Common checks:

```sh
pnpm lint
pnpm lint:fix # Apply safe lint fixes; review the diff
pnpm format:check
pnpm test
pnpm typecheck
pnpm build
pnpm test:e2e
```

Biome lints supported source and configuration files across the repository, including new apps. It uses the recommended rules, follows `.gitignore`, and excludes generated Next.js declarations and the pnpm lockfile. To format an individual file, run `pnpm exec biome format --write <path>`. Import organisation is disabled. The Next.js quality check also checks formatting with Biome and adds Next.js/React and floating-promise lint rules. Documented inline exceptions preserve the Quran reader's focus and CSS cascade behaviour.

The **Biome lint** GitHub Actions check runs Biome and Ruff on every pull request and push to `main`. Make it a required check in branch protection to enforce lint and formatting before merge.

Run a workspace app directly with `pnpm --filter prototype <script>`.

See the [Prototype README](apps/prototype/README.md) for route-specific browser test files and the boundaries of the test evidence.

### Supabase API demo

**Page:** [Open the Supabase API demo](https://usmaanalii.github.io/personal-tools/supabase/)

Load the Quran chapter catalogue from the public `quran-reader` Edge Function. The demo shows each chapter’s name, meaning and verse count.

For local work on the Supabase example, copy `apps/prototype/.env.example` to `apps/prototype/.env.local` and fill in the project URL and publishable key. GitHub Actions reads the same public values from repository variables named `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

Values prefixed with `VITE_` are included in the browser build. Use only the Supabase publishable key there; it is intentionally public and must be paired with appropriate Row Level Security policies. Never put a Supabase secret or service-role key in a `VITE_` variable or frontend code.

The demo uses the same read-only `GET /functions/v1/quran-reader/v3/chapters` operation as the Quran reader.

## GitHub Pages

GitHub Actions builds Prototype and the shared UI Storybook into one GitHub Pages artifact, then checks its static routes and Storybook preview before publishing. See [Storybook setup and publishing](packages/ui/README.md). The shared UI catalogue is available through Quick access above. The Vite base path defaults to `/personal-tools/`; set `VITE_BASE_PATH=/` when deploying the app at a domain root.

In repository settings, set **Pages > Build and deployment > Source** to **GitHub Actions**.

## Next.js app

**Live app:** [Next.js connection lab](https://next-vercel-supabase-app.vercel.app)

[`apps/next-vercel-supabase-app`](apps/next-vercel-supabase-app/README.md) is an independent Next.js App Router app configured for Vercel and the existing public Supabase demo function.

Select **Check connection** to call Supabase through the Next.js server. The page shows progress, displays the chapter catalogue on success, and lets you retry after a failed request. The app has strict TypeScript, lint and formatting checks, API and page integration tests, and desktop/mobile browser smoke checks.

The Next.js app supports optional Google and email-link sign-in through the shared auth contract. [Next.js sign-in setup](apps/next-vercel-supabase-app/README.md#google-sign-in)

```sh
pnpm dev:next
pnpm check:next
pnpm --filter next-vercel-supabase-app test:e2e
```

Root commands such as `pnpm dev`, `pnpm test`, and `pnpm build` run Prototype. Use `pnpm test:all`, `pnpm typecheck:all`, `pnpm build:all`, or `pnpm test:e2e:all` to run the corresponding scripts across the workspace; `test:all` also includes the Edge Function tests.

See the app README for server-only environment variables and browser checks. After the one-time environment and credential setup, the [shared Vercel release workflow](.github/workflows/VERCEL_RELEASES.md) tests each new production build at its own URL before pointing the public domain at it. The live URLs above stay the same.
