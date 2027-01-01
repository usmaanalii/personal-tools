# Personal Tools

## Quick access

<img src="apps/prototype/src/app/logos/home.svg" width="22" height="22" alt="" align="absmiddle"> [Prototype home](https://usmaanalii.github.io/personal-tools/) — Browse all tools and developer resources.

### Quran tools

- <img src="apps/prototype/src/app/logos/page.svg" width="22" height="22" alt="" align="absmiddle"> [Mushaf Reader](https://usmaanalii.github.io/personal-tools/mushaf-reader/) — Read a printed page and select a word to see its reference.
- <img src="apps/prototype/src/app/logos/vocabulary.svg" width="22" height="22" alt="" align="absmiddle"> [Quran Vocabulary Tracker](https://usmaanalii.github.io/personal-tools/quran-vocabulary-tracker/) — Learn and track Quranic vocabulary (QA preview).
- <img src="apps/prototype/src/app/logos/companion.svg" width="22" height="22" alt="" align="absmiddle"> [Hifdh Companion](https://usmaanalii.github.io/personal-tools/hifdh-companion/) — Recite with hands-free hints and review assisted words by aayah. [Setup guide](apps/prototype/hifdh-companion/README.md)
- <img src="apps/prototype/src/app/logos/recitation.svg" width="22" height="22" alt="" align="absmiddle"> [Hifz Revision Planner](https://usmaanalii.github.io/personal-tools/hifz-revision-planner/) — Track memorisation and revision.
- <img src="apps/prototype/src/app/logos/listening.svg" width="22" height="22" alt="" align="absmiddle"> [Recitation Library](https://usmaanalii.github.io/personal-tools/recitation-library/) — Save links on this device, find them by aayah and play sample recordings.
- <img src="apps/prototype/src/app/logos/library.svg" width="22" height="22" alt="" align="absmiddle"> [Quran Questions & Recall](https://usmaanalii.github.io/personal-tools/quran-questions-recall/) — Save questions beside a passage and practise recall.

Choose your edition, layout, translation and tafsir in [Profile](https://usmaanalii.github.io/personal-tools/profile/). [Reading preferences guide](apps/prototype/profile/README.md)

### Training

- [Workset PR preview](https://personal-tools-preview-git-codex-workset-e84ac6-usyyys-projects.vercel.app/workset/) · [Owner-only Site](https://workset-training-log.steelyhoneysuckle.chatgpt.site) — Log workouts and plan training blocks.

### Technology investigations

- <img src="apps/prototype/src/app/logos/translation.svg" width="22" height="22" alt="" align="absmiddle"> [Quran Word Sources](https://usmaanalii.github.io/personal-tools/quran-translation-grammar/) — Compare grammar, dictionary entries, translations and tafsir for a Quran word. Test how each source should appear in other prototypes.

- <img src="apps/prototype/src/app/logos/digitalkhatt.svg" width="22" height="22" alt="" align="absmiddle"> [DigitalKhatt](https://usmaanalii.github.io/personal-tools/digitalkhatt/) — Compare fixed Mushaf lines with Arabic text that reflows as you zoom.
- <img src="apps/prototype/src/app/logos/tilawa.svg" width="22" height="22" alt="" align="absmiddle"> [Tilawa Lab](https://usmaanalii.github.io/personal-tools/tilawa-lab/) — Recite from memory and reveal the Mushaf word by word.
- <img src="apps/prototype/src/app/logos/explorer.svg" width="22" height="22" alt="" align="absmiddle"> [Quran.com Explorer](https://usmaanalii.github.io/personal-tools/quran-com-content-explorer/?page=19) — Search in Arabic or English, select a word or aayah, hear recitations, compare translations and tafsir, and inspect API responses.
- <img src="apps/prototype/src/app/logos/qul.svg" width="22" height="22" alt="" align="absmiddle"> [QUL Explorer](https://usmaanalii.github.io/personal-tools/qul-resource-browser/?page=19) — Select a word on a Mushaf page to browse Arabic and English QUL resources.
- <img src="apps/prototype/src/app/logos/coverage.svg" width="22" height="22" alt="" align="absmiddle"> [Quran Word & Root Coverage](https://usmaanalii.github.io/personal-tools/quran-word-root-coverage/) — Look up Arabic words and roots and compare dictionary matches.

### Platform experiments

- <img src="apps/prototype/src/app/logos/connection.svg" width="22" height="22" alt="" align="absmiddle"> [Next.js connection lab](https://next-vercel-supabase-app.vercel.app/) — Check the connection from Next.js on Vercel to Supabase.

### Developer resources

- <img src="apps/prototype/src/app/logos/storybook.svg" width="22" height="22" alt="" align="absmiddle"> [Storybook](https://usmaanalii.github.io/personal-tools/storybook/) — Explore components, themes and design decisions.
- <img src="apps/prototype/src/app/logos/api-docs.svg" width="22" height="22" alt="" align="absmiddle"> [API documentation](https://usmaanalii.github.io/personal-tools/api-docs/) — Browse API endpoints, requests and responses.

## Run locally

The [Tilawa Lab guide](apps/prototype/tilawa-lab/README.md) covers offline preparation, hints, saved recordings and optional mistake checks.

The [DigitalKhatt guide](apps/prototype/digitalkhatt/README.md) shows how to try all three reading modes locally.

This pnpm workspace contains three apps. Prototype serves the reading and study tools on GitHub Pages. The Next.js lab calls the same chapter service from a Vercel server. [Workset](apps/workset/README.md) is a mobile workout log with Gym Hero import and optional Supabase sync.

The [Recitation Library guide](apps/prototype/recitation-library/README.md) covers importing Voice Memos, finding recordings by Quran words or reciter, saving links and restoring backups. Storybook uses a separate demo library.

The experimental [Recitation Trial](apps/prototype/recitation-trial/README.md) checks one M4A offline and keeps corrections in memory.

From the repository root, use Node 24 for Prototype and Pages. For Next.js, use the version in [`.nvmrc`](.nvmrc). Corepack selects the pnpm version in [package.json](package.json).

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm hooks:install
```

| To work on              | Start                                       | Setup and checks                                                                           |
| ----------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Reading and study tools | `pnpm dev`                                  | [Prototype routes, public settings and tests](apps/prototype/README.md)                    |
| Quran.com Explorer      | `pnpm --filter prototype dev`               | [Live translations and API catalogue](apps/prototype/quran-com-content-explorer/README.md) |
| Next.js connection lab  | `pnpm dev:next`                             | [Next.js server settings and authentication](apps/next-vercel-supabase-app/README.md)      |
| Personal gym log        | `pnpm --filter workset dev`                 | [Workset import, logging and backups](apps/workset/README.md)                              |
| Shared controls         | `pnpm --filter @scratch-pages/ui storybook` | [Storybook and browser checks](packages/ui/README.md)                                      |

## Change the project

- Choose [development checks](docs/development.md) for your change, including the commit hook, Biome, Ruff and workspace commands.
- Find [script owners, callers and local checks](docs/scripts.md) before changing a command or moving a generator.
- [Application architecture](docs/application-architecture.md) explains where a new tool belongs. Start UI work with the [design workflow](docs/design/SKILLS.md#impeccable-workflow). Use the [style guide](docs/style-guide/README.md) and [component workflow](docs/component-development.md) for implementation.
- For a data change, start with [Edge Functions](supabase/functions/README.md), [shared API schemas](packages/api-contracts/README.md) or the [database guide](docs/database/README.md). For Quran content, check [source selection and permissions](docs/architecture/quran-resource-sources.md).
- For deployment, see [Prototype PR previews](apps/prototype/README.md#vercel-pr-previews), [Pages and Supabase releases](.github/workflows/README.md) or [Next.js releases on Vercel](.github/workflows/VERCEL_RELEASES.md).

Update the [affected guide](docs/development.md#keep-documentation-current) in the same change. Check the [repository rules](AGENTS.md) before committing or publishing.
