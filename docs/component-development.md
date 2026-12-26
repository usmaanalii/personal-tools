# Component development and Storybook

Choose where a control belongs, show its important states and preserve design decisions. For build commands and browser checks, see the [UI package](../packages/ui/README.md#development).

## Ownership and reuse

Search the existing components before creating one. Reuse a shared control when its interface fits. Compose shared controls in the owning app for domain-specific screens and behaviour. Extract a shared component when real consumers need the same domain-neutral behaviour and interface; keep data fetching, feature state and domain rules in the app. Create an app-local component when no existing composition fits. Shared foundations and themes belong to `packages/design-tokens`; reusable controls and primitive integrations belong to `packages/ui`. Preserve Quran-specific glyphs, typography and layout in the prototype.

Search the [shared exports](../packages/ui/src/index.ts), [Prototype routes](../apps/prototype/), [Mushaf renderer](../apps/prototype/src/features/mushaf/) and [Next components](../apps/next-vercel-supabase-app/src/components/) first. Check [icons and labels](../packages/ui/README.md#icons-and-actions) before adding an action.

## Stories

The [Storybook configuration](../packages/ui/.storybook/main.ts) discovers `*.stories.ts` and `*.stories.tsx` under shared UI, Prototype features, `src/app` and immediate route directories. Both builds include [Prototype MDX pages](../packages/ui/.storybook/prototypes/). Place stories beside their component within a discovered directory; add an explicit discovery path if a new owner needs catalogue coverage. Use domain-first titles, CSF3, typed metadata, `autodocs` and descriptions for public props. Keep app stories with the app, and keep app imports out of shared controls.

Show distinct, applicable populated, loading, empty, error and disabled states. Name the outcome and include long content or narrow layouts when they expose a different presentation. Stories are examples, not a replacement for behaviour tests. The existing [verse reading story](../apps/prototype/quran/quran-reader.stories.tsx) composes production components with local fixtures and shows stacked and parallel layouts. The [button story](../packages/ui/src/button.stories.tsx) includes disabled controls.

For Prototype UI slices that include Storybook review, build or update the fixture-backed story with the components the route will use before wiring them into the route. Use deterministic local fixtures and callbacks. Do not require live services or credentials; mock a boundary when the component needs one, and restore any global changes. Bundled QUL page and font assets are local catalogue assets. Keep sensitive data out of fixtures.

Review applicable stories at narrow and wide widths and in supported themes. Exercise keyboard focus, activation and dismissal for interactive controls, inspect accessible names and run accessibility checks. The [catalogue checks and build instructions](../packages/ui/README.md) explain the existing browser checks and their limits. Use Vitest for detailed behaviour; use browser checks for layout and browser integration risks.

## Design History

Keep the problem, alternatives and decision beside the owning component in `design-history/<record-id>/`. Follow [the Design History workflow](design/history.md) for captures, native reports, approval and publication. A proposed design needs separate owner approval for implementation and public sharing.
