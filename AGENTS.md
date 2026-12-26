# Repository guidance

This file owns rules shared by the personal-tools workspace. App-specific additions live in `apps/<name>/AGENTS.md`. Shared personal workflow and skill guidance belongs in the global agent instructions; host-specific workflows belong in that agent's local configuration.

- This repository is a pnpm workspace. Install dependencies from the repository root with the pnpm version specified by `packageManager` in `package.json`, and check for unintended manifest or workspace configuration changes after installation.
- Keep each app independently buildable, testable, and documented in its own `apps/<name>` directory.
- Run an app with `pnpm --filter <app-name> dev`; use the root scripts for the current default app.
- Keep app-specific code in its app directory. Add shared packages only when multiple apps need the same code.
- Use short relative imports for nearby files and the app alias for deep imports within the same app (`@/` in Next.js, `@prototype/` in Prototype). Import shared code through the workspace package's declared exports. When changing an alias, verify it in each tool that loads it because TypeScript's `paths` setting does not rewrite imports.
- Treat all `VITE_*` values as public browser configuration. Never put service-role keys or other secrets in frontend code.
- Keep Supabase schema changes in migrations and require Row Level Security for tables exposed to client applications. Follow the [database guide](docs/database/README.md) to regenerate the schema reference after changing database objects or access rules.
- See [GitHub Actions](.github/workflows/README.md) for CI-specific workflow conventions.

## Test allocation

- When adding a frontend source directory or changing TypeScript configuration, compare tracked `.ts` and `.tsx` files under `apps/` and `packages/` against the combined `tsc --listFilesOnly` output for all frontend projects. Resolve any unintended omissions before reporting full type coverage.
- Put detailed UI behavior, states and copy in Vitest integration tests with real application components and MSW at HTTP boundaries.
- For MSW 3 Node HTTP fixtures, pass `onUnhandledFrame: 'error'` to `server.listen()` so requests without a matching handler fail instead of reaching the network.
- Keep Playwright to short journeys through production assets: navigation, direct loading/refresh, basic responsive fit and distinct browser integration risks. Identify what each browser assertion adds beyond Vitest, including assertions inside existing tests. Use accessible selectors for user-facing outcomes; avoid CSS property assertions and synthetic application transitions in behavior tests.
- `test:smoke` targets an actual deployment without asset replacement or backend interception. Fixture-backed checks do not prove live backend connectivity. Do not maintain a second detailed behavioral suite under a live/mocked split.
- When an implementation issue meets its acceptance criteria and optional live verification remains, create a linked `qa` issue. Include the deployed revision, prerequisites, exact steps, expected results, and the evidence needed to close it. Keep any live check required by the original acceptance criteria open on the original issue.
- When the owner requests manual QA, verify the steps against the current interface. Provide a direct link, exact inputs, actions and expected results. Use interactive Pass, Fail and Skip radio buttons for each check where supported. Summarise the submitted results and distinguish skipped checks from passed checks.
- Keep Edge Function behaviour and contract tests in `supabase/functions/<function>/tests/` and shared Vitest setup in `supabase/functions/tests/`. Run the suites with `pnpm test:functions`. Keep pgTAP suites grouped by capability under `supabase/tests/database/` so `supabase test db` discovers them.
- When adding an opt-in API capability, verify that a consumer can use it independently and alongside related capabilities through the package’s public exports. Extend the [consumer bundle tests](packages/api-contracts/consumer-bundles.test.mjs) to catch unintended dependencies. Keep bundle sizes advisory.
- Review specs over 500 lines for distinct behaviours that can live in named files under the same owner. Keep cohesive cases together when a split would obscure the contract or duplicate expensive setup. Put shared factories, request or render setup, and cleanup in the owning area's `test-utils/`. Keep scenario inputs and assertions in the spec, and compare Vitest discovery before and after a move.
- When generated dictionary bundles are test fixtures, build each bundle once in suite setup for read-only Vitest cases with identical inputs. Give each case a fresh reader and keep fixture generation outside the request test timeout. Generate separate bundles for custom mappings, tests that modify files, and tests of the importer itself.
- Use `fileURLToPath` from `node:url` when passing a fixture script’s `file:` URL to a subprocess as a filesystem path. URL pathnames percent-encode spaces, so the subprocess can receive a path that does not exist.
- If a test that builds dictionary or morphology fixtures fails during concurrent verification, rerun the failing case by itself on both the baseline and the changed revision before classifying it as a regression. Record both results.
- When an issue requires a pre-implementation test-by-test review, complete the baseline review and record it on the issue before editing implementation files. For each in-scope test, capture its file and line, what it sets up and does, and what its assertions prove. Include each parameterized input and link the final verification to the committed revision.

## Documentation

- Follow the [component and Storybook guidance](docs/component-development.md) when building or documenting components.
- Use the [application architecture and promotion guide](docs/application-architecture.md) when choosing app boundaries or promoting an experiment.
- When adding, changing or removing a Supabase Edge Function API operation, update the matching OpenAPI entry in `scripts/api-docs/` in the same change. Reuse the handler's request and response schemas where available and run `pnpm test:api-docs` and `pnpm test:functions`. Get owner approval for changes to the public subset. The Pages release regenerates and publishes the approved reference. [Edge Function API documentation steps](supabase/functions/README.md#change-an-operation)
- Preserve implementation plans and review records on their issue by default. Label historical snapshots, record superseding decisions, and link verification to exact commits. Keep maintained architecture and usage documentation in the repository. Extract reusable lessons into project guidance or the owning skill. Follow an explicitly requested storage location across related issues. Creating local planning files does not imply permission to commit them.
- When completing work that produces maintained guidance needed by an open follow-up issue, link that guidance from the follow-up issue so its implementer can find the current source.
- Follow [Keep documentation current](docs/development.md#keep-documentation-current) for every change, including removals. In the same change, update affected behaviour, setup, environment variables, commands, checks and deployment steps in the app README or its linked guides. Update the root overview when affected.
- Keep the root README's **Quick access** section at the top as a concise directory of live app and tool entry points. Group top-level links by purpose and give each a short description. Leave supporting pages, legacy URLs and individual Storybook entries to in-app navigation or the relevant documentation. Update links when entry points or domains change, and do not present an undeployed URL as live.
- Before handing back a change, check that its documentation and Quick access links match the implemented behavior and deployment status.
- For diagrams in repository documentation, check the rendered result in the intended viewing surface, including mobile when relevant. Mermaid syntax validation alone does not prove rendering: the GitHub mobile app can show the source as a code block. If the intended view does not render it, include a readable image fallback, retain editable source, and document how to keep the image in sync. State when a viewing surface was not verified.

## Dependabot workflow

- Check dependency PRs for overlap and consolidate compatible updates when that simplifies review. Before merging a consolidated PR, recheck each original Dependabot PR's current diff and target versions because Dependabot can update it while the replacement is in review. Close an original PR only after verifying its current update is included in the merged changes.
- For pnpm dependency bumps, update `pnpm-lock.yaml` with the manifest. CI uses `pnpm install --frozen-lockfile`, so a manifest-only bump fails.
- When GitHub connector write actions return 403, use the authenticated `gh` CLI for PR creation and merge if available.
- Prefer Dependabot’s native daily `multi-ecosystem-groups` for one scheduled PR across package ecosystems and directories; use a custom GitHub Actions job only when native grouping cannot meet the workflow.

## Git workflow

- When shell access to GitHub fails, check the connected GitHub tools for the required access and verify the remote head before applying authorized changes.
- In a new checkout, including a fresh Cloud workspace, run `pnpm hooks:install` after installing dependencies. Before committing, verify that `git config --local --get core.hooksPath` reports `.githooks`. This setting persists per checkout.
- The pre-commit hook checks staged files. To catch repository lint failures in unchanged files before pushing, run the repository-wide Biome and Ruff checks in [Development checks](docs/development.md#before-committing).
- After each completed task or independently reviewable unit of work, show the user the changes and ask whether they want them committed and pushed. Leave changes local until that approval.
- Push approved changes only to `main` unless the user explicitly specifies another branch. Do not ask which branch to use; `main` is the default.
- After completing and committing issue work, assess every acceptance criterion against the committed implementation and verification evidence. Record the assessment on the issue with commit links and any evidence limits. After each issue checkpoint is pushed, name any unchecked acceptance criteria the pushed revision now satisfies and say whether the issue was updated. Mark only satisfied criteria complete, and close the issue as completed only when all criteria are covered. Leave issues with unmet acceptance criteria open and record the remaining work. If the owner explicitly directs closure with criteria still unmet, close the issue as **Not planned**, leave those criteria unchecked, and record the decision and the evidence still missing.

## Issue categorisation

Apply these conventions when creating, triaging or starting work on issues. Keep the vocabulary small; add labels only when they support a useful filter.

- When starting work on a repository issue, name the Codex chat `#<number> — <exact issue title>` as soon as the issue is identified. Use a supported session-title tool if available. If it is unavailable, suggest the title once and continue. When asked to rename a chat, preserve the GitHub issue title.
- Do not include model or reasoning-effort recommendations in issues or handoffs, or gate issue work on model selection.
- Choose exactly one work type: `type:feature` (new capability), `type:refactor` (restructure or standardise existing functionality), `type:design` (design exploration, specification or application), `type:bug` (correct a defect), or `type:maintenance` (routine upkeep).
- Apply one or more relevant areas: `area:quran`, `area:design-system`, `area:prototype`, and `area:next-app`. Use the shared area alone for repository-wide design-system work; add app areas when they identify concrete consumers affected by the issue.
- Apply at least one technical domain to every issue, including QA: `domain:frontend` (UI, UX and client behaviour), `domain:backend` (APIs, databases and server logic), `domain:infra` (CI/CD, hosting and operational tooling), or `domain:docs` (standalone documentation and guidance). Prefer one domain; add others only when deliverables span them. Preserve complete vertical slices. Routine tests and documentation do not require extra domains. QA inherits the domain of the behaviour under verification.
- Use the pinned `humanizer` skill and personal notes to keep deliverable specifications concise. Remove redundant prose and repeated guidance while preserving scope, requirements, observable acceptance criteria, checkbox states, slice identifiers and dependencies. Leave handoffs, comments, continuation records, historical decisions, research and verification evidence unchanged.
- `ready-for-agent` means the issue is sufficiently specified for an agent. It does not mean the issue is unblocked, approved for deployment, or exempt from repository commit/push rules. Check its blocking dependencies and explicit prerequisites before starting.
- Apply `needs-decision` when a named owner must select or approve something. State the required decision in the issue. Do not also mark that issue `ready-for-agent` until the decision is resolved and its acceptance criteria are actionable.
- Record dependencies through native blocking relationships when the available tool supports them; otherwise use explicit issue references under **Blocked by**. Avoid duplicating dependency state in a `blocked` label.
- Use milestones to group delivery phases when needed, rather than adding phase labels. Do not introduce priority or size labels without a concrete workflow need.
- Preserve existing Dependabot labels such as `dependencies`, `javascript`, and `github_actions`; these conventions do not require relabelling dependency PRs.
- Add labels without removing unrelated existing labels. Check for duplicates before creating issues, preserve research and unresolved assumptions, and obtain approval of proposed ticket breakdowns before publication.

## Shared UI and branding

See [the style guide](docs/style-guide/README.md) for current ownership and [the adoption inventory](docs/style-guide/adoption.md) for evidence and gaps.

- Shared design tokens own foundation values, semantic mappings and themes. Shared UI owns reusable components, their styles and third-party primitive integrations. Apps own screen composition, feature presentation, data and application behaviour.
- Use Tailwind utilities for all component styling and responsive layouts. Only use raw CSS when Tailwind cannot meet the requirement, and explain why each exception is necessary. Examples include font registration, runtime theme variables and dynamically measured values.
- Introduce shared packages alongside working adoption by real consumers rather than creating speculative foundations.
- Complete shared default-guide adoption across existing user-facing surfaces before Quran branding exploration. Separate technical refactors, visual standardisation, design exploration and approved-brand rollout, with the owner approving the chosen identity.
- Behaviour-only refactors preserve appearance; style-guide adoption may make documented consistency and accessibility improvements while preserving functionality.
- Keep Quran-specific content rendering separate from generic branding. Preserve source-specific mushaf fonts, glyphs and canonical line layout; theme the surrounding interface without overriding those requirements.

## UX/UI design investigation and prototyping

For design investigations, UX reviews, prototypes and design-related GitHub issue preparation, consult `docs/design/SKILLS.md`. Select and read relevant upstream skills before recommending a design direction; use complementary perspectives without loading every skill by default. Apply this workflow during ticket creation as well as implementation.

For new prototypes and substantial redesigns, follow the [image-led exploration workflow](docs/design/SKILLS.md#image-led-exploration) before implementation. Compare at least three independent visual directions, refine the owner's preference in a second round and preserve the concepts in [Storybook Design History](docs/component-development.md#design-history). Compare the implemented views with the approved references. Keep small fixes and refinements proportional to their scope. Keep exploratory prototypes separate from production changes and request approval before implementing a chosen design. Include the specific skills consulted, source links and revisions, design decisions, acceptance criteria and verification approach in proposed issues.

The catalogue contains external references, not installed skills. Do not claim that a skill was invoked unless its instructions were retrieved and read. Do not install, clone, pin or modify skills without approval. Preserve existing shared UI conventions and Quran-specific typography, glyph and canonical layout requirements.
