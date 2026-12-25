# Shared UI and Storybook

`@scratch-pages/ui` owns reusable React controls, shared Tailwind utilities and the Storybook catalogue. Apps compose these controls and own their behaviour. Foundation and semantic variables come from `@scratch-pages/design-tokens`; see the [style guide](../../docs/style-guide/README.md).

`Skeleton` adapts the [shadcn/ui primitive](https://ui.shadcn.com/docs/components/skeleton) to the shared border colour and control radius, without adding dependencies. Give each placeholder dimensions that match its content. It is decorative (`aria-hidden`); callers supply a polite loading announcement and `aria-busy` on the region being updated. Pulse animation runs only when reduced motion is not requested. Storybook's Themes / Components / Skeleton examples show text and card shapes; the Quran reader supplies the loading compositions.

## Icons and actions

Browse **Themes → Foundations → Iconography** in Storybook. **Themes → Components → Icon button** shows the keyboard-operated favourite toggle, selected and disabled actions and a second theme.

Import from `@scratch-pages/ui`. Choose the action name from `IconName`. Keep links as links and use a native button for an action.

```tsx
<IconButton icon="search" label="Search chapters" onClick={openSearch} />
<IconButton icon="favourite" label="Favourite" aria-pressed={saved} onClick={toggle} />
<Button variant="ghost" size="compact" icon="add" onClick={addFollowUp}>
  Add follow-up
</Button>
```

Use an icon alone for familiar actions such as closing a panel or stepping to the next page. Name the action and its object. The label supplies the accessible name and native browser hint. A hint may be unavailable on touch screens. Keep visible words for destructive actions, decisions and unfamiliar destinations. Use a stable label with `aria-pressed` for a toggle and `aria-expanded` for a disclosure. Leave room for the focus ring around the 44px target.

`Icon` draws a decorative 20px SVG in the surrounding text colour. Add named imports from the pinned Lucide React package only in `src/icon.tsx`. Reuse the same action across apps. Check both themes, update the catalogue tests and refresh the package licence in both apps’ public directories when upgrading.

## Development

Use Node 24 and pnpm 9.5.0 for the Pages build. Install from the repository root with `pnpm install --frozen-lockfile`.

```sh
pnpm --filter @scratch-pages/ui storybook        # Local catalogue on port 6006
pnpm --filter @scratch-pages/ui build:storybook  # Standalone static output
pnpm build:pages                                # Prototype plus Storybook
pnpm test:pages                                 # Check the combined artifact in Chromium
pnpm test:catalogue                             # Check built component presentation and accessibility
```

Install the browser first with `pnpm --filter prototype exec playwright install --with-deps chromium`. `test:pages` uses the existing Prototype browser dependency and static server; it does not rebuild. The local Quran route check reuses its existing HTTP fixture; Storybook assets are never intercepted. Avoid running the other Prototype browser suite at the same time because both use port 5173.

Standalone output is `packages/ui/storybook-static/`. The combined build creates `apps/prototype/dist/storybook/` alongside Prototype's index, Quran and Supabase pages. Both outputs are ignored by Git. Storybook's generated asset URLs are relative, so no extra base-path override is required. Run `pnpm build:pages` again after changes; `pnpm build` alone creates only Prototype output.

**Prototypes** has one MDX entry for each published prototype URL. Use the deployed routes as the catalogue inventory, including directly addressable legacy routes. The standalone catalogue links to the public site. The embedded catalogue links to sibling routes and includes the legacy Quran.com Mushaf entry when the build serves that route. When adding a conditional route, verify the embedded sidebar and its links with the route enabled and disabled.

**Themes** contains **Foundations** and **Components**. Foundations includes the semantic theme comparison, which applies the optional `@scratch-pages/design-tokens/catalogue.css` mapping to shared controls. Components includes reusable controls, MushafPage and the stacked and parallel Quran verse examples. `pnpm test:catalogue` checks presentation on port 5174, including responsive verse composition, dialog typography and theme tokens. `pnpm test:pages` verifies the embedded catalogue, its prototype links and asset loading.

The catalogue suite discovers every story from the standalone build's `index.json` and runs axe's automated WCAG 2.2 A and AA checks in Chromium. The semantic-theme comparison uses the `axe-best-practices` tag to add axe's best-practice checks to that scan. New stories are picked up on the next build. Each scan runs after Storybook finishes rendering and any `play` function completes. Use a story or a `play` function to expose additional states such as an open dialog. MDX documentation pages are outside this sweep. Keep targeted application checks for full-page and interaction coverage, and review keyboard and screen-reader behaviour manually.

To run just the accessibility sweep, build standalone Storybook and run `pnpm test:catalogue accessibility.e2e.ts`. Failures identify the story, axe rule and affected selectors.

Import controls from `@scratch-pages/ui` and import `@scratch-pages/ui/styles.css` in the consuming stylesheet. When composing with app-local Tailwind classes, register the app sources with `@source` in that stylesheet; shared control classes are scanned by the package. Styling uses tokens and complete literal utility strings. Button accepts `variant="primary" | "outline" | "ghost"` and `size="default" | "icon" | "compact"`; give icon-only actions an accessible name. Input needs a visible label; ViewSwitcher owns native grouped button semantics while its caller owns the selected value. Dialog owns the Radix integration, modal semantics and shared overlay/surface styles; consumers own responsive dimensions, naming through `DialogTitle`, and dismissal behavior.

Production source scans exclude stories and tests. The catalogue entry imports the same theme definitions and explicitly scans UI and app stories. Keep one utility entry per app so lazy route stylesheets cannot emit competing utility rules. Ordinary presentation uses Tailwind; token/theme definitions, scoped document baselines and source-specific Quran rendering remain CSS.

The dialog interface exports `DialogRoot`, `DialogTrigger`, `DialogClose`,
`DialogContent` and `DialogTitle`. `DialogContent` composes the portal and overlay
internally. Apps use that composition rather than importing those implementation
details. Quran-specific focus restoration remains in Prototype.

The tab interface exports `TabsRoot`, `TabsList`, `TabsTrigger` and `TabsContent`.
It wraps the MIT-licensed `@radix-ui/react-tabs` 1.2.1 primitive with the shared
control colours and focus styles, following the shadcn composition pattern.
Apps own tab labels, selection, activation mode, panel content and dimensions.
The Quran reader uses manual activation so arrow-key focus does not start a
dictionary request. Its real page integration and browser checks exercise the
primitive.

The Storybook Docs addon generates reference pages from stories tagged `autodocs` and their prop descriptions. Storybook needs no environment variables or backend services. Prototype's existing public `VITE_*` configuration still applies to the combined build; never add secrets to stories or browser builds. The app and catalogue use the same Storybook renderer version; see their package manifests and the [dependency record](../../docs/style-guide/README.md#dependency-ownership).

Add each prototype's MDX entry in `.storybook/prototypes/`. Keep component stories beside their owners. Existing IDs for shared controls, MushafPage and the Quran reader verse compositions preserve their published direct links. For the retired navigation overview, use the [Prototype homepage](https://usmaanalii.github.io/personal-tools/). Use the Quran reader or Supabase API demo entry for the retired chapter and loading examples.

**Themes / Components / MushafPage / Docs** shows the generated public prop reference. The standalone build serves the prepared QUL page/font pairs from `qul/`. The combined Pages build loads them from the app's sibling asset directory. [Prototype Mushaf guide](../../apps/prototype/README.md#compose-a-mushaf-page)

## Publishing and verification

The [live catalogue](https://usmaanalii.github.io/personal-tools/storybook/) was first published from [commit `8a5706d`](https://github.com/usmaanalii/personal-tools/commit/8a5706d987b10af7f6bbb2a31e05c13cd20cffc8) by [the successful Pages run](https://github.com/usmaanalii/personal-tools/actions/runs/41484993463) on 2026-11-02. All four hosted browser checks passed without interception, including the existing Prototype routes.

The [Pages workflow](../../.github/workflows/deploy-pages.yml) builds and checks the combined artifact on PRs. Approved relevant pushes to `main`, or manual dispatch on `main`, publish that same checked artifact. Keep a single Pages owner and preserve every existing page. See [workflow verification and recovery](../../.github/workflows/README.md#combined-pages-artifact-and-storybook).

After deployment, run from the root:

```sh
PLAYWRIGHT_BASE_URL=https://usmaanalii.github.io/personal-tools/ pnpm test:pages
```

This checks Storybook navigation and direct-link refresh plus existing page shells against the real host. It does not prove backend connectivity. Visually review the shared button styling in the preview. Record the commit, workflow run and hosted evidence on the owning issue before marking a deployment complete. Keep root Quick access aligned with the verified live URL.

For recovery, revert the faulty change through the approved workflow or rerun a known-good complete-site workflow, then repeat hosted verification. Never upload just the Storybook directory to this Pages site.
