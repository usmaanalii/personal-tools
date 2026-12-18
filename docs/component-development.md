# Component development and Storybook

## Ownership and reuse

Search the existing components before creating one. Reuse a shared control when its interface fits. Compose shared controls in the owning app for domain-specific screens and behaviour. Extract a shared component when real consumers need the same domain-neutral behaviour and interface; keep data fetching, feature state and domain rules in the app. Create an app-local component when no existing composition fits. Shared foundations and themes belong to `packages/design-tokens`; reusable controls and primitive integrations belong to `packages/ui`. Preserve Quran-specific glyphs, typography and layout in the prototype.

## Inventory

The shared UI public exports in [`packages/ui/src/index.ts`](../packages/ui/src/index.ts) are Button, Input, EmailLinkForm, Skeleton, ViewSwitcher, Dialog, Tabs and AccountDeletionDialog. EmailLinkForm and AccountDeletionDialog have no dedicated stories. The [UI README](../packages/ui/README.md) describes their ownership and the catalogue.

The prototype owns app composition in [`src`](../apps/prototype/src), Mushaf rendering in [`src/features/mushaf`](../apps/prototype/src/features/mushaf), and Quran browsing, reading, search and word details in [`quran`](../apps/prototype/quran). Other prototype directories own their labs and Supabase demo. The Next app owns its connection and account components in [`src/components`](../apps/next-vercel-supabase-app/src/components). Check these directories and the shared exports for current components before extracting another one.

## Stories

The [Storybook configuration](../packages/ui/.storybook/main.ts) discovers `*.stories.ts` and `*.stories.tsx` under shared UI, prototype feature directories and immediate prototype route directories. It also discovers prototype MDX pages, with an embedded-build exclusion for the Quran.com Mushaf preview. Place stories beside their component within a discovered directory; add an explicit discovery path if a new owner needs catalogue coverage. Use domain-first titles, CSF3, typed metadata, `autodocs` and descriptions for public props. Keep app stories with the app, and keep app imports out of shared controls.

Show distinct, applicable populated, loading, empty, error and disabled states. Name the outcome and include long content or narrow layouts when they expose a different presentation. Stories are examples, not a replacement for behaviour tests. The existing [verse reading story](../apps/prototype/quran/quran-reader.stories.tsx) composes production components with local fixtures and shows stacked and parallel layouts. The [button story](../packages/ui/src/button.stories.tsx) includes disabled controls.

Use deterministic local fixtures and callbacks. Do not require live services or credentials; mock a boundary when the component needs one, and restore any global changes. Bundled QUL page and font assets are local catalogue assets. Keep sensitive data out of fixtures.

Review applicable stories at narrow and wide widths and in supported themes. Exercise keyboard focus, activation and dismissal for interactive controls, inspect accessible names and run accessibility checks. The [catalogue checks and build instructions](../packages/ui/README.md) explain the existing browser checks and their limits. Use Vitest for detailed behaviour; use browser checks for layout and browser integration risks.
