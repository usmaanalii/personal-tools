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

## Design History

Keep a decision beside its owning prototype or shared component in `design-history/<record-id>/`. Use `record.json` for the stable ID, domain, owner, target, date, status, issue and evidence metadata. Use `decision.md` for the problem, alternatives, choice, rationale and verification links. See the [Quran vocabulary record](../apps/prototype/quran-vocabulary/design-history/vocabulary-word-targets/decision.md) for an example. A record starts as proposed. Mark it accepted after explicit owner approval and link the decision. Record implementation and verification separately when they occur. Preserve rejected alternatives and superseded records, with links to the decisions that replaced them.

When the user requests Impeccable, capture the review or enhancement as part of that run. Start from the exact target and source revision. Use the existing record only if it describes that decision and surface. Record the command, tool version, timestamp, viewport, state and fixture for each capture. For enhancements, capture the baseline and alternatives under matching conditions before removing any temporary variants. Label conceptual mockups separately from rendered screenshots.

Copy the native audit or critique Markdown verbatim into the record's `evidence/` directory after review. Keep the native working history in `.impeccable/`. If native persistence is unavailable, save the delivered report explicitly and describe the limitation. Append each iteration with a new evidence ID and file. Keep the original revision and denominator for every score. Record missing screenshots or unverified outcomes in the decision. Use local PNG, JPEG, WebP or AVIF captures of at most 512 KiB each.

For screenshots and mockups, use `state` as the caption title. Add a short `caption` when the image needs an explanation of the interaction or what it demonstrates.

To compare captures next to the decision text, add a line such as `{{evidence: baseline-phone, alternative-phone}}` in `decision.md` using IDs from `record.json`. Storybook displays the entries in that order. Evidence without an inline reference appears in the appendix. Public builds show approved entries only.

Set `publication` to `approved` on the record and each reviewed evidence entry only after the owner approves public sharing. Keep private reports, account details, unlicensed assets and temporary variant wrappers outside tracked history. A local record can be inspected in a standalone build with `STORYBOOK_DESIGN_HISTORY_PREVIEW=1 pnpm --filter @scratch-pages/ui storybook`. The preview flag is disabled for embedded and CI builds. Restart the preview after adding or removing a record so Storybook refreshes its index.

For an owner review in Storybook, add a `review` array to the approved record. Each question has a stable ID, a screen title, the question, published screenshot IDs from that record and selectable options with stable IDs. Keep IDs stable when editing labels. Give a question a new ID when it asks for a materially different decision.

Set an option’s `evidence` to a screenshot ID listed on its question. Storybook labels the images in evidence order and uses the same label on each linked answer. The selected screenshot and decision link stay visible, and the question and other screenshots sit behind a disclosure.

The owner signs in with the existing Personal Tools account and publishes each answer from the Design History page. **Publish decision** makes the choice and optional rationale public. Publishing again adds a newer entry and preserves the previous link. In the implementation issue, link the exact **Link to this decision** permalink and commit that link as the design record's approval when the approved scope is settled. Record implemented and verified status with app release evidence.

Hosted publishing requires the `design_history__decisions` migration and the existing public Supabase build variables. A Supabase administrator grants publishing to the confirmed owner account only by setting the boolean `design_review_owner` in administrator-managed app metadata. The owner signs in again to receive the updated claim. The database enforces the same permission and accepts only new entries. Apply the migration before publishing the Storybook build and smoke test the public read path and the owner session.

Run `node --test packages/ui/.storybook/design-history/*.test.mjs` to check validation, catalogue fixtures and release selection. A normal Storybook build validates the records and indexes the approved entries by domain, owner and date. Keep catalogue tooling under `packages/ui/.storybook/` so it uses the existing Pages ownership rules. Use the [Pages artifact checks](../.github/workflows/README.md) for nested URLs and refresh. Follow the linked GitHub issue's current continuation when resuming the implementation or evidence collection.

### Native report compatibility

The [pinned Impeccable skill and storage code](https://github.com/pbakaus/impeccable/tree/46fe6de8d5e75961bf8c950f2b6126ca9044c7a6) were checked at skill 4.13.16 and engine 0.1.51. The vocabulary audit persisted native Markdown with a target identity, severity counts and a 20-point denominator. Critique has its own heuristics, with the denominator reflecting applicable heuristics. Its trend reads timestamped snapshots and can include closed ones. Polish closes the exact snapshot it used, and a changed local target can also close a backlog. The archive leaves that workflow intact. A legacy fixture at the pin lacks a denominator. Storybook keeps unknown denominators explicit and groups score histories only when the target, kind, scoring conditions and version match. The scores are scoped assessments.

Git-only Markdown keeps the records portable but offers little catalogue discovery. A separate static viewer would require another build and maintenance surface. Storybook's existing Docs support gives each record a stable link in the existing catalogue. The generated MDX reads the same Markdown and metadata used in Git. If Storybook changes, the source records and assets can move to another viewer.
