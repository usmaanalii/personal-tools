# Shared light style guide

Use the default light theme for production screens. [Design tokens](../../packages/design-tokens/) define foundation values (`--scale-*`) and semantic mappings (`--theme-*`). [Shared UI](../../packages/ui/README.md) owns reusable controls. Apps own layout, wording and behaviour.

Check [adoption and exceptions](adoption.md) when a surface changes and before exploring Quran branding.

## Apply the theme

Import `@scratch-pages/ui/styles.css` once per app. Use complete literal Tailwind classes so the build includes shared background, foreground and focus rules. The builds omit Preflight. Production scans exclude stories and tests.

| Build     | Register sources                                                       | Integration                       |
| --------- | ---------------------------------------------------------------------- | --------------------------------- |
| Prototype | [styles.css](../../apps/prototype/src/app/styles.css)                  | `@tailwindcss/vite`               |
| Next.js   | [globals.css](../../apps/next-vercel-supabase-app/src/app/globals.css) | `@tailwindcss/postcss`            |
| Storybook | [styles.css](../../packages/ui/.storybook/styles.css)                  | Include component and app stories |

Use `@theme inline` to resolve variables on each control. Honour reduced motion. Scope resets to the mounted shell so visiting a lazy route cannot restyle the homepage. Use CSS for font registration, token definitions and runtime measurements such as fitted page fonts. Preserve Arabic shaping, source fonts and canonical line breaks.

Follow [icon and action guidance](../../packages/ui/README.md#icons-and-actions). Keep progress announcements, error alerts and keyboard focus visible. Check long labels at narrow widths.

## Extending the guide

- Reuse an owned control when its semantics, interaction and existing variants fit the action. Use native links for navigation. Give every icon action an accessible name.
- Add a variant when an existing control has the same semantics and behaviour but needs a recurring visual treatment demonstrated by a consumer. Keep complete literal utility strings in the owned control. Add its catalogue example and verify affected consumers.
- Keep a view app-local when its structure or content belongs to the feature. Chapter choices and saved-verse rows are compound content choices, not generic action buttons. Quran word targets preserve provider word shaping. These use native semantics and shared tokens without forcing the generic Button's text layout.
- Add a semantic token only for a named purpose that existing mappings cannot express. Keep its value and theme mappings in design-tokens. Do not create a token for every one-off content dimension or add arbitrary brand values during baseline adoption.
- Promote app-local presentation into shared UI when multiple real consumers need the same semantics and interaction. Move it with those consumers and catalogue coverage. Shared UI must accept data/actions from apps and must not import Quran state, APIs or fixtures.
- Keep feature behaviour in one owner when demonstrating composition. `VerseView` renders the production verse actions, words and translation. Its stacked and parallel-translation stories pass the same fixture data and callbacks; only layout utilities change. Neither layout nor theme has a production switcher.

## Catalogue demonstrations

`Themes / Foundations / Semantic themes / Comparison` renders the same Button, Input and ViewSwitcher under the default mapping and an alternate slate mapping. The optional `@scratch-pages/design-tokens/catalogue.css` import is confined to the story. Production apps import `styles.css` and retain the default theme.

`Themes / Components / Quran verse reading` shows the production verse view stacked and with translation beside Arabic on wider canvases. Both collapse to a single column on narrow canvases. The app owns `VerseView`; generic UI imports no feature code. These examples demonstrate composition and token reuse, not a proposed Quran brand.

## Check ownership

[Pages tests the catalogue](../../.github/workflows/README.md#shared-style-guide). Verify both app builds independently. Compare the same rendered control under both mappings. Changing only the panel background cannot prove inheritance. Confirm the check detects a broken mapping, then restore it. Verify narrow stacking and viewport fit separately. A computed font list alone cannot prove that the font loaded.

## Dependency ownership

Update shared packages and consumers together. Check the [UI](../../packages/ui/package.json), [Prototype](../../apps/prototype/package.json) and [Next](../../apps/next-vercel-supabase-app/package.json) manifests for current versions. Review licences, peer ranges and the [lockfile](../../pnpm-lock.yaml) on upgrades. Compare bundle sizes with the same builder and settings.

[Initial adoption evidence](https://github.com/usmaanalii/personal-tools/issues/28#issuecomment-6651742285) · [Earlier dependency and bundle measurements](https://github.com/usmaanalii/personal-tools/blob/9401b2180763fc23b418e12027f004b8547aba61/docs/style-guide/README.md#bundle-impact) · [Dialog verification](../../apps/prototype/quran/word-dialog-verification.md)
