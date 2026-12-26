# Prototype UI guidance

- Use Tailwind utilities as the default for Prototype styling. Register route sources in both the app and Storybook stylesheets when the route has stories.
- Use the [shared icon library](../../packages/ui/README.md#icons-and-actions) for new and updated controls. Prefer icon-only buttons for familiar actions, retain visible labels for ambiguous or destructive actions, and preserve accessible names, keyboard navigation and 44px touch targets. Reuse existing icons before introducing new ones.
- For changes to the Quran reader's visual design, interaction patterns, responsive layout, or accessibility, consult the `ui-ux-pro-max` skill and use its search workflow. Restore the project skill with `npx skills experimental_install` if it is not installed locally at `.agents/skills/ui-ux-pro-max/SKILL.md`.
- Preserve a calm, content-first reading experience and assess generated recommendations in the Quran reading context. In Quran Vocabulary, give the canonical Mushaf the largest usable reading area, keep controls and meanings outside the Arabic, and restore reading position and focus when they close. Carry the approved typography, spacing and palette through reader tools and recovery states. Give each recovery state a clear next action.
- When restoring focus after an asynchronous operation, preserve any newer focus choice the reader has made.
- When a searchable Prototype page puts filters in a collapsible panel, keep Reset beside the panel label while search or filters are active. Restore the default view and return keyboard focus to search after reset.
- Use “aayah” for the singular in user-facing Quran text. Preserve existing spellings in URLs and data contracts where compatibility requires them.
- Give every Prototype page, including static policy pages, the session-aware account toolbar through the top-level layout. Use the shared toolbar slot for reader-specific placement and keep Storybook outside the layout.
- When increasing the reading area for ordinary pages in the QUL Mushaf Reader, reduce the sheet margins first. Keep the printed lines and their alignment, and verify in portrait and landscape that the full page fits and the page number clears the final line.
- When changing QUL Mushaf scaling, compare normalized word positions across viewport sizes in Linux Chromium as well as local browsers; glyph positions can shift with font size.
- When concealing a Mushaf word for recall, preserve its space in the line and replace its accessible text with a neutral cue until reveal. Check adjacent glyph positions in a real browser and verify with a screen reader that it reads the cue before reveal and the Arabic afterwards.
- In Vite lazy routes, load optional web font stylesheets separately from the route’s CSS imports. A failed font stylesheet request can reject the route’s CSS preload. In Playwright, abort the font request and check that the text and controls still work.

## Prototype structure

- Give every prototype a README covering its mobile user journeys with concise numbered steps, expected results and screenshots. When adding, changing or removing a journey, update the guide in the same change. Recapture affected screenshots whenever the visible interface changes, even if the steps remain the same. Follow the [mobile guide instructions](README.md#development). Before handover, report which journeys and screenshots you verified or explain why no update was needed.
- Keep the page and route integration tests beside `index.html`. Keep small routes flat. As a route grows, group the code and tests for each distinct capability in a named directory. See [Recitation Book](../../docs/application-architecture.md#prototype-route-structure).
- Keep route-specific code private to its prototype. When another route needs the same capability, move the shared part to its common owner and import it directly.
- Before moving a story below the route root, check the story patterns in `packages/ui/.storybook/main.ts` and compare the discovered stories before and after the move.

## GitHub Pages routes

- Build each directly addressable route as a separate Vite HTML entry point and list it in `vite.config.ts` under `build.rollupOptions.input`. GitHub Pages serves static files without SPA route fallback, so a client-side route alone is not enough for direct links or refreshes.
- Verify each route by opening its URL directly and refreshing it in Playwright.
- When verifying that server-only code stays out of Prototype, inspect the production Vite module graph and emitted chunks with the optional Pages routes enabled. Include lazy imports and check for Edge Function modules and server runtime externals.
- Use one Mushaf Reader page with Tarteel / QUL and Quran.com source options. Preserve each source’s own data and font pairing.

## Test allocation

Follow the root test-allocation policy, with these Prototype-specific requirements:

- When a Prototype acceptance criterion concerns how a calendar state renders, use a clearly labelled simulated date and verify the state in the dated cell with Playwright. Verify date calculations separately against confirmed examples when the criterion covers scheduling. Provide manual QA steps that can be completed immediately. For date-dependent behaviour, use existing eligible records or simulated dates in automated tests. Avoid requiring the owner to wait for future dates unless live verification is an explicit acceptance criterion.
- When a feature saves a learner’s local calendar date, verify that reopening it in a different time zone preserves the original date. Choose two time zones where the local dates differ during verification.
- When adding searchable fields to a structured import, save and reopen an import, then search for text unique to each new field. Keep those terms out of the title and answer so a match proves the field is searchable.
- When filtering paginated search results by Surah or passage range, test a query whose initial provider results all fall outside the selected range despite known matches within it. Verify that incomplete coverage cannot produce a false empty state.
- When a button changes its label to describe the reverse action, find it by its new accessible name before clicking it again. Verify that the original label and results return and the search phrase is preserved.
- When changing Quran Vocabulary grammar filters, test verified saved occurrences under both spelling sources. Check confirmed matches, excluded words and unavailable annotations separately, because the fallback keeps unverified words visible.
- When a dictionary lookup requests multiple stems, test one successful response alongside one failure. Verify that successful entries remain visible during retry and that retry requests only the failed stem.
- jsdom does not prove native dialog focus containment, browser Escape dispatch or rendered geometry. When those details need verification, use a separately justified browser component check or record a scoped manual check; do not claim the smoke suite proves them.
- When adding, removing, or reordering focusable controls in a shared header, check the existing keyboard journeys on affected Prototype pages and run them in Playwright before pushing.
- When testing scroll restoration with sticky navigation, check whether Playwright’s `locator.click()` changes the scroll position before the application handles the click. If it does, verify the control is in the viewport and use `page.mouse.click()` at the centre of its bounding box. Keep the exact scroll-position assertion.
- Colocate Vitest page tests with their owning prototype. Keep the page and its integration tests beside the route’s HTML entry. Shared routing tests belong in `src/app/`. Group browser journeys and domain fixtures under `tests/prototypes/<domain>/`. Keep domain-neutral harness code and HTTP checks under `tests/infrastructure/`.
- Test the static-server HTTP contract once in Vitest’s Node project. If the runner reports `listen EPERM` when binding to loopback, rerun that suite in an environment that permits loopback and report both results.
- When a Node test converts a file URL to a filesystem path, use `fileURLToPath` so paths containing spaces and other encoded characters resolve correctly.
- Use `.e2e.ts` consistently for browser tests; deployment-only cases use `*-deployment.e2e.ts` and are selected by configuration.

For app boundaries and promotion, see the [application architecture guide](../../docs/application-architecture.md).
