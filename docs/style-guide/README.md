# Shared light style guide

`packages/design-tokens` owns foundation values (`--scale-*`) and their semantic light mappings (`--theme-*`). `packages/ui` owns reusable React controls and their styles. Apps own page composition, wording, requests and state. The production default is light. The catalogue demonstrates an alternate slate mapping; production dark mode remains future work. Quran content fonts, glyphs and canonical line layout remain source-specific.

Use the [adoption inventory](adoption.md) for current surfaces, states, exceptions and verification limits. Recheck the route entries and catalogue whenever a surface lands. The inventory is the gate before Quran branding exploration.

Import `@scratch-pages/ui/styles.css` in the app stylesheet and `Button` from `@scratch-pages/ui` in the connection view. The stylesheet supplies CSS variables and Tailwind utilities without Tailwind preflight. Vite uses `@tailwindcss/vite`; Next uses `@tailwindcss/postcss`. Both production builds must contain the complete shared `bg-ui-primary`, `text-ui-on-primary` and focus utility rules. Use literal utility class names so Tailwind finds them.

The adopted Button uses a native button. It has a visible focus outline, a disabled state and a 44px minimum height. Keep a text label on every connection action. Feedback belongs to each app: Prototype exposes its JSON response and polite status; Next exposes an alert on failure and a status on progress/success. Preserve long-text wrapping. Reduced motion sets the shared transition duration to zero.

Prototype home and route-loading shells also consume the default theme. The app owns native navigation links, destination headings and polite loading status. Tailwind utilities consume the shared surface, border, radius, shadow and motion variables. Document resets are conditional on the mounted shell. Keep prototype-specific selectors scoped so loading another tool's styles cannot change the home or demo presentation. Review style isolation, typography and spacing visually through the app and catalogue. Browser tests cover user journeys, accessibility and responsive fit.

The Quran chapter browser and surrounding chrome consume the shared Button and Input. Verse actions and word-dialog close/previous/next actions also use Button. Button provides primary, outline and ghost variants plus default, icon and compact sizes; all retain at least 44px height. Input requires an app-supplied visible label. The catalogue demonstrates ViewSwitcher as a labelled fieldset of native buttons with `aria-pressed`: every option is reached with Tab and activated with Enter/Space. The word dialog uses the owned shared Radix Dialog and Tabs wrappers. Its app owns the title, compact word summary, full-screen mobile layout, scrolling panels and focus policy. Word tabs use manual activation: arrows move focus and Enter/Space selects a panel. Latin verse text uses the shared body font at 16px. Arabic text retains its content-specific font, shaping and line height.

Apps use literal Tailwind classes for layout, typography and interaction states. Prototype generates utilities once in `src/app/styles.css`. Next registers its sources in `globals.css`. Storybook scans component and prototype sources through `packages/ui/.storybook/styles.css`. All three builds omit Preflight. Production scans exclude stories and tests, following [Tailwind's source detection rules](https://tailwindcss.com/docs/detecting-classes-in-source-files).

The shared design tokens use CSS variables so the catalogue can switch themes within a page and the browser can honour reduced motion. Tailwind’s `@theme inline` resolves these variables where each utility is used. Prototype stylesheets register local fonts with `@font-face` and define Tailwind tokens and variants. Components supply values that depend on runtime measurements or data, such as the fitted Quran page font, viewport offsets and chart widths.

Arabic glyphs, typography and word shaping remain app-local. See the [chapter state inventory](../../apps/prototype/quran/chapter-browsing-journeys.md) for visual changes and evidence limits and the [word-dialog verification](../../apps/prototype/quran/word-dialog-verification.md) for modal evidence.

State inventory: each connection begins idle, disables its action while loading, then displays a complete success or failure with another action available. The payload is atomic, so a partial-data state does not apply. Long returned content wraps within its region. Decorative icons, if added to owned controls later, should use `currentColor` and be hidden from assistive technology when a text label already names the action; icon-only actions need an accessible name. Do not add an icon dependency for the current text actions.

Storybook documents the default, loading/disabled, retry and long-label states plus the shared Dialog composition: `pnpm --filter @scratch-pages/ui storybook` for development or `build:storybook` for a static build. The Docs addon generates reference pages for stories with autodocs tags, including their prop descriptions. The [live Storybook catalogue](https://usmaanalii.github.io/personal-tools/storybook/) is published through the combined Pages workflow; the #28 publication and its hosted checks are recorded on [the issue](https://github.com/usmaanalii/personal-tools/issues/28#issuecomment-6651742285). See [the UI package README](../../packages/ui/README.md) for build and deployment instructions. The app smoke tests run axe and fail on violations across the loaded reader and within the open word dialog. Desktop/mobile journeys check responsive fit. Presentation checks separately resolve typography, pointer-target geometry and semantic theme mappings in a browser. Behaviour tests use accessible actions and outcomes.

## Extending the guide

- Reuse an owned control when its semantics, interaction and existing variants fit the action. Use native links for navigation. Give every icon action an accessible name.
- Add a variant when an existing control has the same semantics and behaviour but needs a recurring visual treatment demonstrated by a consumer. Keep complete literal utility strings in the owned control. Add its catalogue example and verify affected consumers.
- Keep a view app-local when its structure or content belongs to the feature. Chapter choices and saved-verse rows are compound content choices, not generic action buttons. Quran word targets preserve provider word shaping. These use native semantics and shared tokens without forcing the generic Button's text layout.
- Add a semantic token only for a named purpose that existing mappings cannot express. Keep its value and theme mappings in design-tokens. Do not create a token for every one-off content dimension or add arbitrary brand values during baseline adoption.
- Promote app-local presentation into shared UI when multiple real consumers need the same semantics and interaction. Move it with those consumers and catalogue coverage. Shared UI must accept data/actions from apps and must not import Quran state, APIs or fixtures.
- Keep feature behaviour in one owner when demonstrating composition. `VerseView` renders the production verse actions, words and translation. Its stacked and parallel-translation stories pass the same fixture data and callbacks; only layout utilities change. Neither layout nor theme has a production switcher.

## Catalogue demonstrations

`Components / Semantic themes / Comparison` renders the same Button, Input and ViewSwitcher under the default mapping and an alternate slate mapping. The optional `@scratch-pages/design-tokens/catalogue.css` import is confined to the story. Production apps import `styles.css` and retain the default theme.

`Prototypes / Quran reader` shows the production verse view stacked and with translation beside Arabic on wider canvases. Both collapse to a single column on narrow canvases. The app owns `VerseView`; generic UI imports no feature code. These examples demonstrate composition and token reuse, not a proposed Quran brand.

## Check ownership

Shared UI and token changes trigger Prototype E2E, the Pages catalogue checks and Next's quality/production-browser checks. Pages owns the catalogue build and prefix-aware browser checks. Next builds its own consumer independently and does not repeat the catalogue build. The short Vitest app/function suites remain in Pages to gate publication and in Prototype E2E to gate standalone verification. See [workflow ownership](../../.github/workflows/README.md#shared-style-guide).

For this catalogue's semantic-theme demonstration, compare a rendered shared control under both mappings. Different panel backgrounds alone do not establish that the control receives the alternate mapping. Confirm the check fails when that mapping is deliberately broken, then restore it. The reader composition checks must establish narrow stacking as well as viewport fit. A computed `font-family` comparison establishes the configured family list; it does not prove a web font downloaded or rendered.

## Dependency ownership

The workspace owner updates the shared packages and both app consumers together. Versions selected on 2026-11-02: Tailwind CSS, `@tailwindcss/vite`, and `@tailwindcss/postcss` 4.3.3 (MIT); Storybook and `@storybook/react-vite` 10.6.5 (MIT); `@axe-core/playwright` 4.14.0 (MPL-2.0, test-only); and `@types/react` 19.3.0 (MIT, type-only). Issue #26 adds `@radix-ui/react-dialog` 1.1.23 (MIT) to the owned UI package; its declared React and React DOM peers include React 19. These licences are from exact-version npm registry metadata and package manifests. Storybook 10.6.5 declares Vite 8 and React 19 compatible peer ranges. Repeat independent builds on upgrades. The lockfile pins transitive versions.

The local mobile reader update adds MIT-licensed `@radix-ui/react-tabs` 1.2.1
to the owned UI package. It follows the existing Radix ownership boundary and
the shadcn tab composition pattern. Its React and React DOM peer ranges include
React 19. The app retains its existing Dialog primitive. No drawer dependency
or new environment variable is required.

## Bundle impact

Measured on 2026-11-02 by building the unchanged `95a935d` archive and the local #24 tree with the same pnpm 9.5.0, Vite 8.3.5 and Next 16.4.3 versions. The initial comparison, before removing the unused Radix Slot API, found Playground's `/supabase/` CSS grew from 0.38 to 0.86 kB gzip (+0.48 kB); its route JS grew from 1.03 to 2.40 kB gzip (+1.37 kB). The shared entry JS grew from 69.99 to 70.24 kB gzip (+0.25 kB). Next's complete `.next/static` CSS grew from 808 to 1129 bytes gzip (+321 bytes), and its complete static JS from 206095 to 207342 bytes gzip (+1247 bytes). After the cleanup, Playground's route CSS is 0.88 kB gzip, route JS 1.11 kB gzip, and shared entry JS 69.98 kB gzip. The final Next webpack build contains 1125 bytes gzip of CSS and 205245 bytes gzip of JS; those totals are not directly comparable with the earlier Turbopack build totals. These are build-asset totals, not per-visit transfer measurements; Storybook and axe are not part of the shipped app bundles.

Issue #26 bundle comparison (3 November 2026) uses the unchanged `281b2e6` archive and the current Playground build with pnpm 9.5.0, Vite 8.3.5 and Node 24.22.2. The Quran route's main-entry, shared-schema, Quran-reader JS and Quran CSS chunks total 105.89 kB gzip at baseline and 119.52 kB with the owned Dialog (+13.63 kB). The main JS changes +0.25 kB, shared schemas +12.57 kB, Quran reader JS +0.53 kB and Quran reader CSS +0.28 kB. These are Vite per-chunk gzip estimates. The exact package, React 19 compatibility, browser evidence and single-commit rollback path are in the [#26 verification record](../../apps/prototype/quran/word-dialog-verification.md).
