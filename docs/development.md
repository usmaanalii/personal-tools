# Developing Personal Tools

[Install from the repository root](../README.md#run-locally), then choose checks for the part you changed. Commands below use the pinned `pnpm`. Enable the Corepack shims or prefix commands with `corepack`.

## Choose checks

| Scope         | Commands from the root                                                                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Prototype     | `pnpm test`, `pnpm typecheck`, `pnpm build`, `pnpm test:e2e`                                                                       |
| Next.js       | `pnpm check:next`, `pnpm --filter next-vercel-supabase-app test:e2e`                                                               |
| Workspace     | `pnpm test:all`, `pnpm typecheck:all`, `pnpm build:all`, `pnpm test:e2e:all`                                                       |
| Backend       | `pnpm test:functions`, [Deno and database checks](../supabase/functions/README.md#tests)                                           |
| Combined site | [Install the API viewer](../supabase/functions/README.md#preview-the-api-reference), then `pnpm build:pages` and `pnpm test:pages` |
| Release rules | `pnpm test:release` or either half, `pnpm test:release:pages` or `pnpm test:release:vercel`. These use fixtures and do not deploy. |

Workspace commands run the corresponding script wherever it exists. `test:all` includes Edge Functions. `typecheck:all` includes app tooling, browser tests and Storybook. Check each app's runtime requirements before running across workspaces.

Use Vitest for page behaviour and handlers. Reserve Playwright for production builds, direct navigation, refresh and browser behaviour. Each app's `test:smoke` uses an existing deployment and its real backend. [Test allocation](../AGENTS.md#test-allocation) explains how to choose.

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
