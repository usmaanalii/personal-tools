# Prototype UI guidance

## Prototype-specific instructions

Keep guidance shared by several prototypes here. Put durable rules specific to one prototype in its own `AGENTS.md` and link it from this section. Create a local guide only when there is distinct guidance to preserve. When another prototype adopts the same rule, move it to the shared guidance and remove the local duplicate.

Read the relevant guide even when the change starts in shared code, a route entry point or browser tests.

- [Hifdh Companion](hifdh-companion/AGENTS.md) for recitation tracking and timed hints.
- [Mushaf Reader](mushaf-reader/AGENTS.md) for QUL page layout.
- [Hifz Revision Planner](hifz-revision-planner/PRODUCT.md) for the learner’s workflow, exercise-book identity and reading constraints. From `apps/prototype`, use `context --target hifz-revision-planner` and check that the [planner brief](.impeccable/surfaces/hifz-revision-planner.md) loads.
- [Quran Questions & Recall](quran-questions-recall/AGENTS.md) for answer concealment and Qaf rendering.
- [Quran Word Sources](quran/AGENTS.md) for dictionary lookups on the `quran-translation-grammar` route.
- [Quran Vocabulary Tracker](quran-vocabulary-tracker/AGENTS.md) for reading layout and grammar filters.

## Shared interface

- Use Tailwind utilities as the default for Prototype styling. Register route sources in both the app and Storybook stylesheets when the route has stories.
- Use the [shared icon library](../../packages/ui/README.md#icons-and-actions) for new and updated controls. Prefer icon-only buttons for familiar actions, retain visible labels for ambiguous or destructive actions, and preserve accessible names, keyboard navigation and 44px touch targets. Reuse existing icons before introducing new ones.
- Follow the [Impeccable workflow](../../docs/design/SKILLS.md#impeccable-workflow) before presenting a mockup or changing the UI. For Quran reader design, interaction, responsive layout or accessibility changes, also use the installed `ui-ux-pro-max` search workflow to check a specific question raised by the review. Check shared skills before reporting a missing skill.
- Before redesigning reader controls, compare equivalent interactions in other Quran prototypes. Reuse established patterns while preserving reader-specific keyboard behaviour, touch targets and reading position.
- Follow Arabic right-to-left reading order across all Quran prototypes. Place Next on the left and Previous on the right for pages, words, verses and chapters. Where Mushaf pages support swiping, swipe right for the next page and left for the previous page. Keep arrow direction, accessible names and actions consistent. Verify both directions in a real browser on mobile and desktop.
- Preserve a calm, content-first reading experience and assess generated recommendations in the Quran reading context. Carry the approved typography, spacing and palette through reader tools and recovery states. Give each recovery state a clear next action.
- When a searchable Prototype page puts filters in a collapsible panel, keep Reset beside the panel label while search or filters are active. Restore the default view and return keyboard focus to search after reset.
- Use “aayah” for the singular in user-facing Quran text. Preserve existing spellings in URLs and data contracts where compatibility requires them.
- Give every Prototype page, including static policy pages, the session-aware account toolbar through the top-level layout. Use the shared toolbar slot for reader-specific placement and keep Storybook outside the layout.
- Maximise the reading area in full-page Mushaf prototypes. Reuse `ReadingPage` for overlay controls and keep the printed page stationary when menus toggle. Keep `MushafPage` independent of menu behaviour so embedded readers can provide their own controls. Verify repeated taps, hold gestures, word selection and page swiping on mobile and desktop.
- Keep reader-specific button styles and sizing overrides outside the printed Mushaf sheet. Let `ReadingPage` own the default behaviour of hiding controls on aayah activation. Readers that require aayah details must explicitly opt in.
- When changing Mushaf editions, fonts or scaling, compare normalized word positions across viewport sizes in Linux Chromium and local browsers. Measure interactive word targets directly at narrow and wide widths. Axe can report inconclusive results for overflowing glyphs. Run the full Storybook catalogue checks before pushing.
- When concealing a Mushaf word for recall, preserve its space in the line and replace its accessible text with a neutral cue until reveal. Check adjacent glyph positions in a real browser and verify with a screen reader that it reads the cue before reveal and the Arabic afterwards.
- In Vite lazy routes, load optional web font stylesheets separately from the route’s CSS imports. A failed font stylesheet request can reject the route’s CSS preload. In Playwright, abort the font request and check that the text and controls still work.

## Prototype structure

- For a Reader data change, follow [Module and spec placement](../../docs/development.md#module-and-spec-placement). Prototype runs the offline importer specs under `tests/infrastructure/`. The Edge Function owns the source data, import commands and runtime readers.
- Give every prototype a README covering its mobile user journeys with concise numbered steps, expected results and screenshots. When adding, changing or removing a journey, update the guide in the same change. Recapture affected screenshots whenever the visible interface changes, even if the steps remain the same. Follow the [mobile guide instructions](README.md#development). Before handover, report which journeys and screenshots you verified or explain why no update was needed.
- Keep the page and route integration tests beside `index.html`. Keep small routes flat. As a route grows, group the code and tests for each distinct capability in a named directory. See [Hifz Revision Planner](../../docs/application-architecture.md#prototype-route-structure).
- Keep route-specific code private to its prototype. When another route needs the same capability, move the shared part to its common owner and import it directly.
- For story moves, apply the `storybook` discovery check against `packages/ui/.storybook/main.ts`.

## GitHub Pages routes

- Build each directly addressable route as a separate Vite HTML entry point and list it in `vite.config.ts` under `build.rollupOptions.input`. GitHub Pages serves static files without SPA route fallback, so a client-side route alone is not enough for direct links or refreshes.
- Give each Quran prototype a distinct SVG logo in the existing Islamic design style. Reuse it on the homepage, in the prototype header and as the favicon. Provide a matching 180×180 PNG `apple-touch-icon` on every HTML entry point, including subpages. Hide the header logo when reading controls are hidden.
- Verify each route by opening its URL directly and refreshing it in Playwright.
- When moving a Prototype route, check whether it handles sign-in or account-deletion returns for other prototypes. If it does, update the Supabase Auth redirect allowlist, deletion callbacks and any templates that name the route. Verify the deployed return URLs and confirm that retired paths no longer serve the app.
- When renaming a prototype, trigger a download failure and an error during use. Check both recovery headings against the new name in the tool directory.
- When renaming a Mushaf tool, test the longest wrapped title on a narrow phone in Linux Chromium. Check that the page number and controls remain fully visible after a direct load and refresh.
- When verifying that server-only code stays out of Prototype, inspect the production Vite module graph and emitted chunks with the optional Pages routes enabled. Include lazy imports and check for Edge Function modules and server runtime externals.
- Keep edition selection and naming exclusively in Profile → Reading. All prototypes must use the account’s saved preference, defaulting to QUL 1405H for guests and accounts without a saved choice. Preserve each edition’s data and font pairing and the original locations of saved records.

## Test allocation

Follow the root test-allocation policy, with these Prototype-specific requirements:

- For calendar rendering, verify the dated cell in Playwright with a labelled simulated date. Check scheduling calculations separately against confirmed examples.
- When adding or changing interactive Mushaf elements, audit every consumer that counts, indexes or navigates word buttons. Use `getMushafWords` for word-only Playwright selectors. Verify touch targets, keyboard navigation, normalized word positions and screenshot recognition. Run the affected desktop and mobile journeys and the full Storybook catalogue before pushing.
- When changing recitation screenshot recognition, run the recognition catalogue tests in Linux Chromium and local WebKit before pushing. Use labelled synthetic screenshots and verify exact word references, mark categories and false positives across combinations of text colours and historical highlights. Keep private screenshots out of the repository.
- Use the `testing` data and fixtures reference for learner dates across time zones, searchable fields after reopening an import and later-page matches within Surah or passage filters.
- When reversing a search action, check that the original results and label return and the search phrase survives. Follow the accessible-name check in `react-testing`.
- jsdom does not prove native dialog focus containment, browser Escape dispatch or rendered geometry. When those details need verification, use a separately justified browser component check or record a scoped manual check; do not claim the smoke suite proves them.
- When testing background work, confirm the page actually became hidden and visible again. Playwright can keep a tab marked visible after switching tabs. For suspension tests, also verify freeze and resume events where supported, then check that the task kept its progress and finished. Record any unverified device behaviour for manual QA.
- When adding, removing, or reordering focusable controls in a shared header, check the existing keyboard journeys on affected Prototype pages and run them in Playwright before pushing.
- When testing a prototype’s logo in Playwright, wait for the destination controls and use a role-based locator. The shared opening screen remains in the DOM after navigation, so an unscoped image query can match its hidden logo.
- For sticky navigation, follow the `front-end-testing` scroll restoration check and assert the exact reading position.
- Colocate Vitest page tests with their owning prototype. Keep the page and its integration tests beside the route’s HTML entry. Shared routing tests belong in `src/app/`. Group browser journeys and domain fixtures under `tests/prototypes/<domain>/`. Keep domain-neutral harness code and HTTP checks under `tests/infrastructure/`.
- Test the static-server HTTP contract once in Vitest’s Node project. If the runner reports `listen EPERM` when binding to loopback, rerun that suite in an environment that permits loopback and report both results.
- Use `.e2e.ts` consistently for browser tests; deployment-only cases use `*-deployment.e2e.ts` and are selected by configuration.
- When adding, moving or renaming a Prototype browser spec, update its entry in `scripts/release-shared/prototype-tests.mjs` and include every route it exercises. An unassigned spec forces both test suites to run in full. Before pushing, verify the mapping from the repository root with `node --test scripts/prototype-e2e/collections.test.mjs`.

For app boundaries and promotion, see the [application architecture guide](../../docs/application-architecture.md).
