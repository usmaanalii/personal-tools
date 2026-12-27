---
target: Quran vocabulary reader, word details, learned library, chapter browse and search
max_score: 20
p0_count: 0
p1_count: 0
p2_count: 1
p3_count: 1
total_score: 15
title: "Quran vocabulary reader · Prototype"
target_identity: "repo:apps/prototype/quran-vocabulary-tracker"
timestamp: 2026-12-22T11-10-53Z
slug: quran-vocabulary-tracker
---
## Audit health score

| Audit dimension | Score | Evidence |
|---|---:|---|
| Accessibility | 3/4 | Escape dismissed word details and returned focus to the selected word at all three viewports. Axe reported no confirmed application violations in the sampled states. Contrast and hidden-focus checks in the modal require manual review. |
| Performance | 3/4 | The source requests each canonical page’s data and font in parallel. Browser timing, scroll performance and real network costs were outside this run. |
| Theming | 3/4 | Surrounding controls and text use shared semantic roles. The modal scrim uses a fixed translucent black. Alternate themes and forced colours were outside this run. |
| Responsive design | 3/4 | All 11 measured states fit the viewport horizontally. The learning action fits in short landscape. The portrait panel can still cover the selected word. |
| Implementation integrity | 3/4 | The canonical page remains mounted during lookup. The detector identified one isolated line-wrap issue in the guest library. |
| **Total** | **15/20** | **Good within the reviewed scope** |

## Implementation integrity

The QUL Mushaf remains the primary surface. Word details preserve the Arabic word, gloss, attribution, learning action and word traversal while leaving most of the page visible. In the measured desktop and short landscape layouts the side panel avoids the selected word. The portrait example still loses its selected line under the panel.

## Scope and observed checks

Reviewed the local build of [172d52d](https://github.com/usmaanalii/personal-tools/commit/172d52d9a9f092b7550f009937145aae8d437f6b) in Chrome 159.0.8154.113. Impeccable 4.13.16 at [46fe6de8](https://github.com/pbakaus/impeccable/tree/46fe6de8d5e75961bf8c950f2b6126ca9044c7a6), engine 0.1.51, found zero source matches in the vocabulary directory. The rendered detector ran on word details, reader controls, the chapter index, the search form and the guest library at 390 × 844 and 1280 × 900 CSS px, plus word details at 844 × 390. Chapter data was synthetic and external origins were blocked. Search here refers to the direct Arabic-query form. The in-reader Find result and return journey has separate [release verification](https://github.com/usmaanalii/personal-tools/issues/196#issuecomment-7929725318).

The overlay found one mobile guest-library pattern. Axe reported only a landmark issue in the injected overlay itself. Rerunning the same route without the overlay at both sizes produced zero violations. Axe left `aria-hidden-focus` incomplete on the word modal at three viewports and `color-contrast` incomplete in the portrait and landscape modal. These are automated observations. Phone keyboards, assistive technology, safe-area hardware, live accounts, touch gestures, browser zoom and manual contrast were outside this audit.

## Findings

| ID | Severity | Area | Finding and next check |
|---|---|---|---|
| A1 (F1) | P2 | Responsive design | On page 19 at 390 × 844, the word panel occupied y=464.5–844 and the selected word occupied y≈573–605. The panel fully covered that word. The Close and learning actions remained available, and Escape restored focus. If this is addressed, verify the selection can be revealed while keeping the canonical print geometry and the modal controls reachable. |
| A2 | P3 | Implementation integrity | At 390 × 844, the guest-library sign-in sentence wrapped its final word onto a line by itself. Impeccable flagged it as `straggler`. The sign-in link remained visible. The same detector check at 1280 × 900 reported zero findings. |

At 844 × 390 the learning link was 44 CSS px high and its lower edge was at y≈295. The panel began at x=460 and the selected word ended at x≈346. The observed word and learning action fit without overlap.

## Recommended actions

1. **P2 · `/impeccable adapt`** — Check the selected line’s position in dense portrait pages if the owner chooses to address A1.
2. **P3 · `/impeccable clarify`** — Shorten the guest sign-in sentence if A2 is taken up.
3. **`/impeccable polish`** — Recheck the three viewports if either change lands.
