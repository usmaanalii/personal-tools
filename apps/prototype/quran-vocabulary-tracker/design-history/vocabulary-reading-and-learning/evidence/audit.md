---
target: Quran vocabulary reader, word details, learned library, Surah browse and search
p3_count: 0
total_score: 15
max_score: 20
p0_count: 0
p1_count: 1
p2_count: 2
title: "Quran vocabulary reader · Prototype"
target_identity: "repo:apps/prototype/quran-vocabulary-tracker"
timestamp: 2026-12-21T18-01-10Z
slug: quran-vocabulary-tracker
---
## Audit health score

| Dimension | Score | Evidence |
|---|---:|---|
| Accessibility | 3/4 | Escape and focus return to the selected word worked. Arabic query input computed RTL. Axe findings requiring review remain. |
| Performance | 3/4 | Source loads the page JSON and page-specific font in parallel and caches page metrics. A production trace and real network timing are unverified. |
| Theming | 3/4 | Reader and detail use shared semantic tokens. The dialog has a hard-coded overlay colour. Alternate theme and forced colours are unverified for this journey. |
| Responsive design | 2/4 | The layouts tested fit the viewport horizontally. The landscape word footer partly clips the learning action. Phone word targets require further spacing and exception review. |
| Implementation integrity | 4/4 | The canonical reader, language metadata, shared controls and attribution are coherent in scope. Source and rendered detector runs reported zero matching patterns. |
| **Total** | **15/20** | **Good within the scope observed** |

Integrity verdict passes for product specificity and shared components in scope. One major issue and two minor findings. No blocking issue was observed.

- **P1 · Word details.** At 844 × 390 the pinned navigation partly covers Sign in to learn in the scrollable body. Compare with the 390 × 844 capture where the full action is visible. Keep the action visible at rest for a short gloss. Verify reading order and action reachability with long text and safe areas. Suggested command `/impeccable adapt`.
- **P2 · Reader.** Page 19 contains 146 labelled word buttons. At 390 × 844, 32 have a width or height below 24 CSS pixels and all 146 have a dimension below 44. At 844 × 390 none is below 24 and 33 are below 44. This is a bounds observation. The applicable spacing or essential exception was not adjudicated. Preserve canonical geometry and evaluate the access paths described in the earlier word-target history. Suggested command `/impeccable audit`.
- **P2 · Reader and dialog manual follow-up.** Axe reported zero violations across ten rendered captures. Incomplete results covered contrast on reader or dialog and three hidden-focus candidates under the modal in both viewports. Escape restored focus in the two tested views. Inspect the incomplete cases with keyboard and assistive technology before making a conformance claim. Suggested command `/impeccable audit`.

Impeccable skill 4.13.16, engine 0.1.51. Scope was the vocabulary prototype at 787628c268c8bae98d78e9539a9b0bd885cae020. Browser overlay ran on five representative screens at 390 × 844 and 1280 × 900. Axe and manual checks ran in Chromium 159.0.8154.6 at 390 × 844 and 844 × 390, with external origins blocked, local QUL assets and synthetic account and HTTP fixtures. There was no physical device, screen-reader, production trace or live account check.

## Recommended actions

1. **P1** `/impeccable adapt` for learning-action reachability in short landscape.
2. **P2** `/impeccable audit` for word-target spacing, incomplete checks and the keyboard path on the selected design.
3. `/impeccable polish` after the owner selects a direction and its implementation is ready to verify.
