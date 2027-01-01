# Shared UI and Storybook

Import reusable controls from `@scratch-pages/ui` and load `@scratch-pages/ui/styles.css` in the app stylesheet. See [theme setup](../../docs/style-guide/README.md) for source registration and [component development](../../docs/component-development.md) for new stories and design records.

## Development

Use Node 24 and the [workspace setup](../../README.md#run-locally). Run from the root.

```sh
pnpm --filter @scratch-pages/ui storybook
pnpm --filter @scratch-pages/ui typecheck
pnpm --filter @scratch-pages/ui build:storybook
pnpm test:catalogue
```

Install Chromium before testing with `pnpm --filter prototype exec playwright install --with-deps chromium`. The dev catalogue runs on port 6006. Browser checks serve the standalone build on 5174. Rebuild after changes and after a combined Pages build.

Before running `pnpm test:catalogue`, rebuild standalone Storybook with `STORYBOOK_DESIGN_HISTORY_PREVIEW` unset. Private Design History previews omit the decision controls that the catalogue checks expect.

**Prototypes** links to the public tools in standalone mode and sibling routes in the embedded build. **Themes** groups foundations and components. The Docs addon builds prop references from `autodocs` stories. Keep fixtures free of credentials. For [MushafPage](../../docs/prototype/mushaf.md#compose-a-mushaf-page), standalone Storybook serves its own QUL pairs and the embedded catalogue shares Prototype's assets.

The catalogue suite discovers every story from the standalone build's `index.json` and runs axe's automated WCAG 2.2 A and AA checks in Chromium. The semantic-theme comparison uses the `axe-best-practices` tag to add axe's best-practice checks to that scan. New stories are picked up on the next build. Each scan runs after Storybook finishes rendering and any `play` function completes. Use a story or a `play` function to expose additional states such as an open dialog. MDX documentation pages are outside this sweep. Keep targeted application checks for full-page and interaction coverage, and review keyboard and screen-reader behaviour manually.

To run just the accessibility sweep, build standalone Storybook and run `pnpm test:catalogue accessibility.e2e.ts`. Failures identify the story, axe rule and affected selectors.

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

## Compose controls

- Use Button for actions and native links for destinations. Give Input a visible label. ViewSwitcher groups native buttons and leaves selection to the caller.
- Reserve the primary fill for the next action. Give peer choices such as “Try again” and “Recalled” the same `soft` variant. Use `outline` for an alternative and `ghost` for secondary actions. For a text selector, keep `variant="ghost"` and set `aria-pressed` so the underline follows the selection. Icon toggles keep their filled pressed state. Keep the full 44px target when the visible label or fill is smaller.
- Use `Input` for single-line fields and `className="ui-field"` on native dropdowns. Both use a 2.75rem height, 1rem text and 0.75rem horizontal padding. Let the layout set the width. Use `ui-field-size` to keep those dimensions in a custom theme such as the Hifz Revision Planner.
- Size each [Skeleton](https://ui.shadcn.com/docs/components/skeleton) to match the incoming content. It is decorative and respects reduced motion. Supply a polite status and mark the region `aria-busy`.
- Use `DialogRoot`, `DialogTrigger`, `DialogClose`, `DialogContent` and `DialogTitle`. Content owns the Radix portal and overlay. The app supplies dimensions, accessible naming, dismissal and focus restoration.
- Use `TabsRoot`, `TabsList`, `TabsTrigger` and `TabsContent`. Apps choose labels, selection and activation mode. Manual activation lets users move focus without starting dictionary requests.

## Publishing and verification

Follow [Pages assembly and recovery](../../.github/workflows/README.md#combined-pages-artifact-and-storybook). The PR workflow verifies the combined build. The release workflow publishes Prototype, [Storybook](https://usmaanalii.github.io/personal-tools/storybook/) and the public API reference together. Never upload only the catalogue.

After deployment check navigation, direct refresh and shared controls in the preview. Record the revision, workflow run and hosted evidence on the owning issue. Check the live URL in [Quick access](../../README.md#quick-access).
