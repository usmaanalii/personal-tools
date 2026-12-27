# Recitation Book

A learner needs to see which pages are due, where each sits in the schedule and what to repeat after a recitation. The handwritten ledger inspired the weekly grid. The goal is to preserve that familiar arrangement while automating the dates.

## Choosing the ledger

The daily list made the next action prominent but hid intervals. The timeline explained individual mistakes but made comparing pages harder. The owner preferred the ledger because several pages and days remain visible together.

{{evidence: directions}}

## Refining the identity

The owner chose the exercise book. Use ivory squared paper, a double margin, navy headings, aligned numerals and raspberry annotations. Keep the weekly calendar as home. Borrow stage columns from the second option and aayah rows from the third. Use shapes and text alongside colour.

{{evidence: ledger-options}}

## Applying the direction

{{evidence: six-screens}}

Return to the same row after review. Keep the page identifier visible on narrow screens. A timetable, practice recommendation or mistake count in these boards is illustrative. Verify each against the scheduling and review rules before implementation.

## Evidence and next checks

ChatGPT Image Generation rendered these boards from the owner's workflow and feedback. [Impeccable new-work guidance](https://github.com/pbakaus/impeccable/blob/46fe6de8d5e75961bf8c950f2b6126ca9044c7a6/plugin/skills/impeccable/reference/new-work.md) informed the independent directions and [Frontend Design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) informed the stationery theme. No CLI audit ran. Evidence timestamps use the generated files' modification times. The revision identifies the repository baseline for archiving. Dimensions refer to the boards.

The visual preference was expressed in conversation. The design record remains proposed pending a linked owner decision. [Issue #225](https://github.com/usmaanalii/personal-tools/issues/225) tracks the interactive examples.

## Rendered prototype

The week and stage tables keep the page column pinned while the dates or stages scroll. Compared with the board, navigation and a labelled key use some space above and below the calendar. That space keeps the actions discoverable and lets the tables preserve their columns on a phone. The review uses editable numeric controls and text feedback. The practice circles carry a textual count, and the return actions restore focus without reopening or scrolling the whole ledger.

- [Today](./?path=/story/hifz-revision-planner--today) keeps overdue obligations separate from today’s read. [Progression](./?path=/story/hifz-revision-planner--progression) places the consolidation column before stages 1–1 through 1–9.
- [New page](./?path=/story/hifz-revision-planner--new-page) previews the verified QUL page 291 boundaries. [Review marks](./?path=/story/hifz-revision-planner--review-marks) lists every aayah on the page, with sample mistake counts on six rows.
- [Practice](./?path=/story/hifz-revision-planner--practice) shows the sample range and repetition count. [Mistake history](./?path=/story/hifz-revision-planner--mistake-history) shows dated mistake counts by aayah.
- [Empty](./?path=/story/hifz-revision-planner--empty), [saving](./?path=/story/hifz-revision-planner--saving), [failed save](./?path=/story/hifz-revision-planner--failed-save) and [completed](./?path=/story/hifz-revision-planner--completed) show the transitions around the same sample. Retry in the failed example records the retained counts.

{{evidence: rendered-today, rendered-progression, rendered-progression-landscape}}
{{evidence: rendered-new-page, rendered-review-marks, rendered-practice, rendered-mistake-history}}
{{evidence: rendered-empty, rendered-saving, rendered-failed-save, rendered-completed}}

### Dates and marks

The fixture uses a fixed week beginning 21 December 2026. For page 291, 21 December is day one, 22–27 December are the six daily recitations, and 28 December is day eight. The other pages entered consolidation on different days. Finishing or missing one read does not change later dates. The original mockup placed a rest dash on 27 December for page 289. The sequence confirmed for [#227](https://github.com/usmaanalii/personal-tools/issues/227) puts rest on 26 December and recitation on 27 December.

The page 291 review uses the synthetic mistake counts specified in [#232](https://github.com/usmaanalii/personal-tools/issues/232). The matched sample shows the practice range in [#233](https://github.com/usmaanalii/personal-tools/issues/233). The prototype keeps its changes in session memory. It uses the Prototype account toolbar only on the app route.

### QA refinements

The captures above show the first interactive version. The ledger now fills the window, and **Page menu** reveals Home and account links. Tapping a count field starts a replacement while keeping the old count until a new value is entered. New page shows the passage and start date, and Progression explains when spaced review starts after daily recitation.

### Verification

The captures come from the embedded Storybook 10.6.7 build (`STORYBOOK_EMBEDDED_IN_PROTOTYPE=1 pnpm --filter @scratch-pages/ui build:storybook`) in Playwright Chromium 159.0.8154.6. Each record’s revision is the worktree base and the rendered changes were local at capture time. The viewport labels refer to the browser viewport before full-page capture. The landscape example was panned to the last stage.

The Pages checks opened and refreshed the static route at 320 × 720 CSS pixels with the slab font request blocked. They opened the overdue cell with the keyboard and checked that returning focused that cell. At 667 × 375 CSS pixels with doubled CSS zoom, the page had no horizontal overflow and the first column stayed visible while the nested table panned. Playwright and Chromium’s accessibility tree confirmed the due, read, rest and overdue names. Axe reported no violations in the six story panels at 390 × 844. The local Design History preview loaded all eleven captures. A physical phone and a screen-reader session were outside this run.
