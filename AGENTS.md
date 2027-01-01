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

- Use [Module and spec placement](docs/development.md#module-and-spec-placement) when planning, implementing and reviewing a capability. Identify its owner and public outcome first. Check the nearest reference implementation, fixture lifetime and runner discovery before moving code or tests.
- For new frontend source directories or TypeScript configuration changes, apply the `typescript-strict` coverage check to tracked `.ts` and `.tsx` files in `apps/` and `packages/` across all frontend projects.
- Put detailed UI behavior, states and copy in Vitest integration tests with real application components and MSW at HTTP boundaries.
- Use the strict MSW 3 Node setup in `front-end-testing` for both apps. Unmatched HTTP requests must fail.
- Keep Playwright to short journeys through production assets: navigation, direct loading/refresh, basic responsive fit and distinct browser integration risks. Identify what each browser assertion adds beyond Vitest, including assertions inside existing tests. Use accessible selectors for user-facing outcomes; avoid CSS property assertions and synthetic application transitions in behavior tests.
- `test:smoke` targets an actual deployment without asset replacement or backend interception. Fixture-backed checks do not prove live backend connectivity. Do not maintain a second detailed behavioral suite under a live/mocked split.
- When an implementation issue meets its acceptance criteria and optional live verification remains, create a linked `qa` issue. Include the deployed revision, prerequisites, exact steps, expected results, and the evidence needed to close it. Keep any live check required by the original acceptance criteria open on the original issue.
- For manual QA, follow the checklist guidance in `acceptance-review`. Give the owner steps only for the verified live URL. If the change or required test data is unavailable there, say what blocks QA. Summarise the tester’s results.
- Keep Edge Function behaviour and contract tests in `supabase/functions/<function>/tests/` and shared Vitest setup in `supabase/functions/tests/`. Run `pnpm test:functions` for handler and contract tests. Run `pnpm test:functions:api` for real local Supabase integration tests. The handler suite uses intercepted requests and cannot verify gateway authentication, database policies or persisted changes. Keep pgTAP suites grouped by capability under `supabase/tests/database/` so `supabase test db` discovers them.
- For opt-in API capabilities, apply the `api-design` isolation and combination checks in the [consumer bundle tests](packages/api-contracts/consumer-bundles.test.mjs). Keep bundle sizes advisory.
- Follow [Test maintenance](docs/development.md#test-maintenance) for specs over 500 lines, test moves, generated dictionary or morphology fixtures and required baseline reviews. Record required reviews on the issue before implementation.

## Documentation

- Follow the [component and Storybook guidance](docs/component-development.md) when building or documenting components.
- Use the [application architecture and promotion guide](docs/application-architecture.md) when choosing app boundaries or promoting an experiment.
- When adding, changing or removing a Supabase Edge Function API operation, update the matching OpenAPI entry in `scripts/api-docs/` in the same change. Reuse the handler's request and response schemas where available and run `pnpm test:api-docs` and `pnpm test:functions`. Get owner approval for changes to the public subset. The Pages release regenerates and publishes the approved reference. [Edge Function API documentation steps](supabase/functions/README.md#change-an-operation)
- Keep plans and review records on their issue by default. Label historical snapshots, record superseding decisions and link verification to exact commits. Follow an explicit storage request across related issues. Local plans need approval before committing.
- Keep maintained architecture and usage guides here. Use `record-lesson` to separate shared techniques from workspace decisions before adding project instructions.
- Keep shared database guidance and the domain directory in the [database guide](docs/database/README.md). For each app with substantial database behaviour, maintain `apps/<name>/DATA.md` and link it from the app README and the directory. Record app-specific invariants, persistence behaviour, migration safeguards and verified failure modes there. Distinguish current behaviour from agreed changes and open decisions.
- When completing work that produces maintained guidance needed by an open follow-up issue, link that guidance from the follow-up issue so its implementer can find the current source.
- Follow [Keep documentation current](docs/development.md#keep-documentation-current) for every change, including removals. In the same change, update affected behaviour, setup, environment variables, commands, checks and deployment steps in the app README or its linked guides. Update the root overview when affected.
- Keep the root README's **Quick access** section at the top as a concise directory of live app and tool entry points. Group top-level links by purpose and give each a short description. Leave supporting pages, legacy URLs and individual Storybook entries to in-app navigation or the relevant documentation. Update links when entry points or domains change, and do not present an undeployed URL as live.
- Before handing back a change, check that its documentation and Quick access links match the implemented behavior and deployment status.
- Apply the `visual-explainer` rendering and fallback checks to documentation diagrams. Include GitHub mobile when relevant because it can display Mermaid source as text.

## Dependabot workflow

- Consolidate overlapping Dependabot updates when that simplifies review. Follow the `devops-engineer` checks before merging the replacement and closing each original PR.
- For pnpm dependency bumps, update `pnpm-lock.yaml` with the manifest. CI uses `pnpm install --frozen-lockfile`, so a manifest-only bump fails.
- When GitHub connector write actions return 403, use the authenticated `gh` CLI for PR creation and merge if available.
- Prefer Dependabot’s native daily `multi-ecosystem-groups` for one scheduled PR across package ecosystems and directories; use a custom GitHub Actions job only when native grouping cannot meet the workflow.

## Git workflow

- After merging branches that both changed `pnpm-lock.yaml`, run `pnpm install --frozen-lockfile` in a clean checkout before pushing, even if Git merged the lockfile automatically.
- When shell access to GitHub fails, check the connected GitHub tools for the required access and verify the remote head before applying authorized changes.
- In a new checkout, including a fresh Cloud workspace, run `pnpm hooks:install` after installing dependencies. Before committing, verify that `git config --local --get core.hooksPath` reports `.githooks`. This setting persists per checkout.
- The pre-commit hook checks staged files. To catch repository lint failures in unchanged files before pushing, run the repository-wide Biome and Ruff checks in [Development checks](docs/development.md#before-committing).
- After each completed task or independently reviewable unit of work, show the user the changes and ask whether they want them committed and pushed. Leave changes local until that approval.
- For Prototype changes that need manual QA before release, default to the [draft PR preview workflow](apps/prototype/README.md#review-a-prototype-pr). Identify the affected tools and propose a branch when requesting commit, push and PR approval. Reuse the existing PR and branch for updates. Only push this work directly to `main` if the user explicitly requests it.
- After each approved Prototype PR push, [verify the protected preview](docs/development.md#verify-a-protected-prototype-preview) at the new head from a trusted checkout. Discover the preview without the secret. Have the owner confirm the Ready deployment and manually replace the single allowed hostname if it changes. Read fresh Cloud status before authentication. Report Cloud access, local browser results, shared QA and required checks separately. Share verified tool links as soon as they work. Obtain merge approval after QA, review and required checks pass.
- For all other work, push approved changes to `main` unless the user specifies another branch.
- After completing and committing issue work, assess every acceptance criterion against the committed implementation and verification evidence. Record the assessment on the issue with commit links and any evidence limits. After each issue checkpoint is pushed, name any unchecked acceptance criteria the pushed revision now satisfies and say whether the issue was updated. Mark only satisfied criteria complete, and close the issue as completed only when all criteria are covered. Leave issues with unmet acceptance criteria open and record the remaining work. If the owner explicitly directs closure with criteria still unmet, close the issue as **Not planned**, leave those criteria unchecked, and record the decision and the evidence still missing.

## Issue categorisation

Apply these conventions when creating, triaging or starting work on issues. Keep the vocabulary small; add labels only when they support a useful filter.

- When starting work on a repository issue, read its title and labels, then name the current Codex chat `#<number>(<acronym>) - <short description>`, as in `#306(QV) - Add optional choices to vocabulary review`. Preserve any name the user explicitly chose. Use a supported session-title tool if available. If it is unavailable, suggest the title once and continue.
  - Use only `feature:*` labels. Drop `feature:` and take the uppercase initials of the hyphenated words. Use the digits alone for a version such as `v2`. Join multiple acronyms with `+` in label order, as in `#282(QSL+QQR2) - Review Qaf imports and retry failed turns`. With no feature label, use `#<number> - <short description>`.
  - For QA chats, put `QA` before the issue number, as in `QA #254(QRL) - Match Voice Memos offline on iPhone`.
  - Summarise the issue in a few words that distinguish it from other pinned chats. Leave the GitHub title unchanged.
- Do not include model or reasoning-effort recommendations in issues or handoffs, or gate issue work on model selection.
- Choose exactly one work type: `type:feature` (new capability), `type:refactor` (restructure or standardise existing functionality), `type:design` (design exploration, specification or application), `type:bug` (correct a defect), or `type:maintenance` (routine upkeep).
- Apply one or more relevant areas: `area:quran`, `area:design-system`, `area:prototype`, and `area:next-app`. Use the shared area alone for repository-wide design-system work; add app areas when they identify concrete consumers affected by the issue.
- For each prototype an issue concerns, add its prototype-specific label alongside the area labels. Reuse the existing label or create one following the repository’s naming pattern, such as `feature:quran-recitation-library`. Give each prototype-specific label a colour no other repository label uses. Check the full palette before creating or recolouring any label so prototype colours stay unique.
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

For Workset screens, follow [the Workset review steps](apps/workset/AGENTS.md) before designing, implementing or reviewing a change.

Start UI design, mockups, reviews, design tickets and implementation with [the Impeccable workflow](docs/design/SKILLS.md#impeccable-workflow). Use it to decide what the user should see and do, including on small refinements. Use UI UX Pro Max for supporting research. Record what informed the decision and what you verified.

For new prototypes and substantial redesigns, follow the [image-led exploration workflow](docs/design/SKILLS.md#image-led-exploration) before implementation. Compare at least three independent visual directions, refine the owner's preference in a second round and preserve the concepts in [Storybook Design History](docs/component-development.md#design-history). Compare the implemented views with the approved references. Keep small fixes and refinements proportional to their scope. Keep exploratory prototypes separate from production changes and request approval before implementing a chosen design. Include the specific skills consulted, source links and revisions, design decisions, acceptance criteria and verification approach in proposed issues.

The catalogue contains external references, not installed skills. Do not claim that a skill was invoked unless its instructions were retrieved and read. Do not install, clone, pin or modify skills without approval. Preserve existing shared UI conventions and Quran-specific typography, glyph and canonical layout requirements.
