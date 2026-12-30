---
target: Hifz Revision Planner
p3_count: 1
total_score: 14
max_score: 20
p0_count: 0
p1_count: 2
p2_count: 2
title: "Hifz Revision Planner · Prototype"
target_identity: "file:/workspace/personal-tools/apps/prototype/hifz-revision-planner"
timestamp: 2026-12-30T13-28-53Z
slug: hifz-revision-planner
---
# Hifz Revision Planner · Technical audit

| Dimension | Score | Evidence |
| --- | --- | --- |
| Accessibility | 2 | Hidden progress count and low-contrast placeholders. |
| Performance | 3 | Local recognition reads a full canvas and retains a backup during replacement. No device benchmark. |
| Theming | 3 | Consistent paper and ink tokens except browser placeholder colours. |
| Responsive layout | 3 | Sampled states fit narrow screens. An isolated ellipsis remains in the Arabic excerpt capture. |
| Implementation consistency | 3 | Coherent exercise book. Dialog disclosure arrows differ. |
| Total | 14/20 | Good |

The implemented planner has a coherent identity. Keep the Arabic underline patterns that distinguish mark types. The two contrast findings are additional to the design critique. Three other observations overlap F6, F11 and F14.

| ID | Severity | Evidence and impact | Recommendation |
| --- | --- | --- | --- |
| T1 | P1 | reading-form.tsx 345. The manual placeholder measured 4.26:1 against paper. Normal text needs 4.5:1 under WCAG 1.4.3. | Use opaque muted ink in the shared field style and explain a blank count. |
| T2 | P1 | calendar/progression.tsx 181. The only visible search prompt has the same contrast issue. | Apply the same shared field fix. The existing muted ink gives about 6.9:1. |
| F6 | P2 | recitations.tsx 198. Today has no accessible count. | Expose the progress text and check the save announcement. |
| F11 | P2 | marked-aayah.tsx. Punctuation occupies a line in the saved mobile example. | Keep the omission mark with the adjacent word. |
| F14 | P3 | recitation-book.css 25. Dialogs have different disclosure cues. | Match the surrounding book controls. |

## Evidence

Impeccable detect reported one source warning in marked-aayah.tsx 92. Its accent underline conveys mark type. The browser overlay reported one hit in Today, two in manual entry, one in results, one in All pages and none in New page. Three type-scale warnings missed the visible distinction between heading weights and sizes. The two placeholder warnings are actionable. The separate alignment tool only reached the signed-out sample.

Headless Chromium used synthetic signed-in data at 390 × 844. Axe found no violations in Today, Up next, Overdue, Tomorrow, This week, Future readings or Reading results. Contrast remained incomplete. Enter opened all six tested disclosures with focus retained. The tested views fit 320, 390 and 1280 CSS pixels. No physical phone, screen reader or authenticated remote QA session was tested.

## Recommended actions

Address placeholder contrast, restore progress semantics, adapt Arabic line wrapping, repeat the audit and use Impeccable polish on approved changes.
