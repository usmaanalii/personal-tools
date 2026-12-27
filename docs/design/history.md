# Record a design decision in Storybook

Use this workflow to preserve alternatives, request an owner decision and link the approved design to its implementation. For everyday component examples, follow [the story guide](../component-development.md#stories).

## Create the record

Keep a decision beside its owning prototype or shared component in `design-history/<record-id>/`. Use `record.json` for the stable ID, domain, owner, target, date, status, issue and evidence metadata. Use `decision.md` for the problem, alternatives, choice, rationale and verification links. See the [Quran vocabulary record](../../apps/prototype/quran-vocabulary-tracker/design-history/vocabulary-word-targets/decision.md) for an example. A record starts as proposed. Mark it accepted after explicit owner approval and link the decision. Record implementation and verification separately when they occur. Preserve rejected alternatives and superseded records, with links to the decisions that replaced them.

When the user requests Impeccable, capture the review or enhancement as part of that run. Start from the exact target and source revision. Use the existing record only if it describes that decision and surface. Record the command, tool version, timestamp, viewport, state and fixture for each capture. For enhancements, capture the baseline and alternatives under matching conditions before removing any temporary variants. Label conceptual mockups separately from rendered screenshots. For an independent redesign, derive the proposed direction from documented user journeys and product constraints. Capture the existing UI as the audit baseline and label benchmark references by platform.

## Capture evidence

For [image-led exploration](SKILLS.md#image-led-exploration), archive each generated board as `kind: mockup` with a stable ID, useful alt text and a caption describing the choice it tested. Keep the first round, refinements and selected reference in order. Record the generator, source of the brief, image dimensions and any illustrative content in the decision. Use synthetic examples and exclude private inputs. Confirm permission to commit assets to the repository separately from approval for public Storybook display.

When implementation exists, add `kind: screenshot` captures from interactive stories. Pair each with its reference using inline evidence IDs. Compare hierarchy, typography, spacing and interaction at the intended sizes. Link the stories and record intentional differences, remaining gaps and checks performed. A generated mockup cannot verify behaviour, accessibility or an audit result.

Copy the native audit or critique Markdown verbatim into the record's `evidence/` directory after review. Keep the native working history in `.impeccable/`. If native persistence is unavailable, save the delivered report explicitly and describe the limitation. Append each iteration with a new evidence ID and file. Keep the original revision and denominator for every score. Support claimed usability and technical improvements with observed task outcomes or measured checks. Compare scores under matching routes, fixtures, viewports and rubrics, with controlled prototype results in a separate series. Record missing screenshots or unverified outcomes in the decision. Use local PNG, JPEG, WebP or AVIF captures of at most 512 KiB each.

Link each journey and distinct UI state in the proposed design to a rendered example, including applicable loading, empty and recovery states. Keep superseded concepts in the design history and show the current proposal in the active gallery. For a learner walkthrough, link directly to the interactive version of the design under review and keep earlier concepts available through Design History for audit. Before sharing a learner walkthrough, run the steps from the linked story’s initial state and spell out any setup the learner needs to do. Use `state` as the caption title and add a short `caption` when the image needs an explanation.

To compare captures next to the decision text, add a line such as `{{evidence: baseline-phone, alternative-phone}}` in `decision.md` using IDs from `record.json`. Storybook displays the entries in that order. Evidence without an inline reference appears in the appendix. Public builds show approved entries only.

## Review and publish

Set `publication` to `approved` on the record and each reviewed evidence entry only after the owner approves public sharing. Keep private reports, account details, unlicensed assets and temporary variant wrappers outside tracked history. A local record can be inspected in a standalone build with `STORYBOOK_DESIGN_HISTORY_PREVIEW=1 pnpm --filter @scratch-pages/ui storybook`. The preview flag is disabled for embedded and CI builds. Restart the preview after adding or removing a record so Storybook refreshes its index.

For an owner review in Storybook, add a `review` array to the approved record. Each question has a stable ID, a screen title, the question, published screenshot IDs from that record and selectable options with stable IDs. Keep IDs stable when editing labels. Give a question a new ID when it asks for a materially different decision.

Set an option’s `evidence` to a screenshot ID listed on its question. Storybook labels the images in evidence order and uses the same label on each linked answer. The selected screenshot and decision link stay visible, and the question and other screenshots sit behind a disclosure.

The owner signs in with the existing Personal Tools account and publishes each answer from the Design History page. **Publish decision** makes the choice and optional rationale public. Publishing again adds a newer entry and preserves the previous link. In the implementation issue, link the exact **Link to this decision** permalink and commit that link as the design record's approval when the approved scope is settled. Record implemented and verified status with app release evidence.

Hosted publishing requires the `design_history__decisions` migration and the existing public Supabase build variables. A Supabase administrator grants publishing to the confirmed owner account only by setting the boolean `design_review_owner` in administrator-managed app metadata. The owner signs in again to receive the updated claim. The database enforces the same permission and accepts only new entries. Apply the migration before publishing the Storybook build and smoke test the public read path and the owner session.

Run `node --test packages/ui/.storybook/design-history/*.test.mjs` to check validation, catalogue fixtures and release selection. A normal Storybook build validates the records and indexes the approved entries by domain, owner and date. Keep catalogue tooling under `packages/ui/.storybook/` so it uses the existing Pages ownership rules. Use the [Pages artifact checks](../../.github/workflows/README.md) for nested URLs and refresh. Follow the linked GitHub issue's current continuation when resuming the implementation or evidence collection.

## Compare native reports

Keep [Impeccable reports](https://github.com/pbakaus/impeccable/tree/46fe6de8d5e75961bf8c950f2b6126ca9044c7a6) verbatim. Audit and critique can use different denominators. Leave unknown denominators explicit. Compare scores only for matching targets, report kinds, conditions and versions. A closed native snapshot can still appear in a trend.
