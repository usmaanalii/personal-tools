---
target: Quran vocabulary v2 independent design audit
p3_count: 0
total_score: 13
max_score: 20
p0_count: 0
p1_count: 2
p2_count: 1
title: "Quran vocabulary"
target_identity: "repo:apps/prototype/quran-vocabulary-tracker"
timestamp: 2026-12-23T16-17-36Z
slug: quran-vocabulary-tracker
---
# Technical audit for the Quran Vocabulary design review

The guest prototype expresses a coherent reading system. It preserves the print layout, presents Arabic text to the accessibility tree, and exposes selection and word navigation consistently. The major release risks are in the geometry of the reader rather than visual anti-patterns.

## Scope and provenance

- Public [Quran Vocabulary QA preview](https://usmaanalii.github.io/personal-tools/quran-vocabulary-tracker/) on 23 December 2026, around 16:12–16:15 UTC. The HTML referenced `main-BBh9l2Iz.js` and `main-Ce0zppDA.css`. Local source inspected independently at `ab6b9d47a0c65b806218a7b348402791f0b30c6a`. No deploy-to-commit equivalence was assumed.
- Impeccable skill 4.13.16, using `detect --json` on the `apps/prototype/quran-vocabulary-tracker` source directory and on the deployed reader at 390×844 and 1440×900. A second 390×844 scan covered page 19, standalone Search, Browse and guest Library. All commands exited 0. Raw files are `source.json`, `phone.json`, `wide.json`, and `phone-routes.json`. Chrome was supplied through `PUPPETEER_EXECUTABLE_PATH`.
- Page 19 was measured in fresh guest Playwright Chrome 159.0.8154.113 contexts at 320×640, 390×844, 844×390, and 1440×900 CSS px. Record files are `browser-metrics.json` and `more.json`. The screenshots are real browser captures in emulated viewports. No physical phone, signed-in learning-state verification, screen reader session, browser-zoom conformance pass, or throttled performance profile was included. No live browser overlay was used.
- axe Playwright 4.14.0 used WCAG A/AA tags through 2.2 in sampled states. No violations were reported for the first reading page, phone and wide Word details, Browse, populated English Search, or guest Library. The zero automated findings cannot settle keyboard visibility, touch accuracy or WCAG conformance.

## Audit health score

| Dimension | Score | Evidence |
|---|---:|---|
| Accessibility | 2/4 | Named controls, semantic Arabic and repeatable dialog focus return. Keyboard focus and touch access are compromised by page-control overlays and dense glyph targets in some viewports. |
| Performance | 3/4 | Page-specific font loading kept requests scoped to the current page. At page 19 the WOFF2 transferred 135,788 bytes and the common JavaScript transferred 96,260 bytes. This single-network sample gives no field-performance or throttled-device estimate. |
| Theming | 3/4 | The observed light palette uses semantic tokens and a consistent focus treatment. Night reading, high contrast and other supported modes require separate verification before any broader claim. |
| Responsive design | 2/4 | No document-level horizontal overflow at sampled widths. Narrow and wide reader chrome overlaps text under measured conditions, and phone glyph proximity makes exact touch selection harder. |
| Implementation integrity | 3/4 | Pass for a coherent product-specific system. Impeccable returned zero primary findings. One guest Library line-wrap advisory merits editorial review only. |
| **Total** | **13/20** | Acceptable using Impeccable’s rating band. The score describes the sampled guest journeys. |

## Findings

| ID | Severity | Finding | Evidence and direction |
|---|---|---|---|
| B1 | P1 | Page controls obscure Mushaf lines and word targets | On page 19 with controls revealed, hit tests at word-box centers met the opaque header or footer for 19 words at 320×640 and 9 at 1440×900. The narrow screen loses most or all of the first and last readable lines. Keyboard focus can enter the obscured area. At 390×844 and 844×390, none of the visible centers were blocked in the sampled scroll position. Reserve layout space or manage scroll insets when controls appear. Verify full focus-indicator visibility and reading access. Relevant source is `vocabulary-reader.tsx` lines 423, 481 and 594. [W3C Focus Not Obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) |
| B2 | P1 | Dense Mushaf words are difficult touch targets | Of 146 interactive words on page 19, 32 had a dimension below 24 CSS px at 390×844, and 24 of those failed the 24 px spacing geometry. At 320×640 the figures were 51 and 44. None were below 24 px on the sampled landscape and wide layouts. The geometry supports a usability finding. The sacred text layout and available equivalents matter before adjudicating conformance. Keep canonical positioning and offer an equivalent large-target aayah or word-selection control. Relevant source is `src/features/mushaf/mushaf-page.tsx` lines 417–425. [W3C Target Size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) |
| B3 | P2 | The ordinary forward tab path reaches page navigation after the entire printed page | With controls visible and DOM order intact, there are 146 glyph buttons between Hide page controls and Previous page on page 19. Put an accessible bypass or direct page navigator immediately before the reading region and keep individual words reachable. This is a keyboard-efficiency issue. |

The only detector-only signal was a `straggler` advisory in the guest Library paragraph at 390×844. The sentence ends with “reader.” on a short last line. This is a normal wrap under responsive text sizing and was excluded from substantive issue counts. Impeccable flagged no layout issue here. The overlay, target and tab-order findings came from browser measurements.

## Positive checks

- Enter on Show page controls moved focus to Browse chapters. Enter on a word opened a named dialog, and Escape restored focus to that word after the close lifecycle at all four sizes.
- A CDP-synthesized right swipe at 390×844 moved from page 19 to page 20. This verifies the expected page advance in Chromium emulation only.
- A submitted guest search for “mercy” showed named results with Arabic, aayah reference and attributed English translation, including Al-Fatihah 1:1 and 1:3. Browse and guest Library deep links loaded in independent browser contexts.

## Recommended Impeccable follow-through

1. `/impeccable adapt` for B1 and B2. Test the proposed reading viewport at 320 and 390 CSS px, short landscape, and wide desktop with dense pages and keyboard focus.
2. `/impeccable layout` for B3. Exercise the early page-jump and accessible lookup routes with keyboard and touch.
3. `/impeccable polish` after any design implementation. Re-run against the same page and compare measured viewport outcomes before relying on a score change.
