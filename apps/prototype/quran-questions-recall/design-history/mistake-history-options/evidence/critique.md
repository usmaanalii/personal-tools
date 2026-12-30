---
target: "Mistake history panel for #284"
p3_count: 0
url: "http://127.0.0.1:5174/personal-tools/iframe.html"
pr:
title: "Mistake history"
total_score: 24
max_score: 40
na_heuristics:
p0_count: 0
p1_count: 2
p2_count: 5
heuristics: [{"n":1,"score":2},{"n":2,"score":3},{"n":3,"score":3},{"n":4,"score":3},{"n":5,"score":3},{"n":6,"score":2},{"n":7,"score":2},{"n":8,"score":2},{"n":9,"score":3},{"n":10,"score":1}]
target_identity: "repo:apps/prototype/quran-questions-recall/study-mistakes.tsx"
target_fingerprint: "sha256:cb26b41221b3c219a7c8d028505e3a5de5e1a228fa2f27755379750973169f9a"
target_path: apps/prototype/quran-questions-recall/study-mistakes.tsx
timestamp: 2026-12-30T17-33-28Z
slug: quran-questions-recall-study-mistakes-tsx
---
Method: dual-agent (A: design_a · B: design_b)

# Mistake history at 390 × 844

The reader preserves the printed page, highlights the exact occurrence and returns to the date. Three choices and an optional note keep logging simple. The panel gives daily totals more space and emphasis than the word the learner wants to practise.

## Design health

| Heuristic | Score | Next point |
|---|---|---|
| Status | 2 | F2 |
| Real-world match | 3 | F3 |
| Control | 3 | F6 |
| Consistency | 3 | F4 |
| Prevention | 3 | F6 |
| Recognition | 2 | F4, F5 |
| Efficiency | 2 | F1 |
| Minimalism | 2 | F1, F3 |
| Recovery | 3 | F7 |
| Help | 1 | F6 |
| Total | 24/40 | Acceptable |

## Priority issues

A returning reader scrolls past a longer list of totals each day. Put daily counts behind a disclosure with /impeccable distill. Show a brief save confirmation with /impeccable clarify so the learner can distinguish a successful entry from a cancellation. Use /impeccable layout to group the five facts in the word heading.

## Reader experience

Casey has to scan the same dates twice. Jordan may wonder whether Resolve affects one date or every occurrence. Sam gets informative button names but a failed group action reports at the top of the panel. The mistake type disappears when a learner opens the recorded page. Which details should still fit above the fold after thirty days of practice?

The visual review found competing priorities in the panel. The source scan and alignment checks found no defects. The browser flagged the intentional ivory background. No live overlay was used.

## All findings

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| F1 | P1 | 7, 8 | DailyCounts | Every day adds a row before the first word. | Collapse daily counts. |
| F2 | P1 | 1 | StudyReader.onFinish | Save and Cancel end identically. | Announce successful saves beside the reader. |
| F3 | P2 | 2, 8 | Word heading | Five facts compete. | Pair word and reference, count and status. |
| F4 | P2 | 4, 6 | Occurrence list | Repeated Open word labels dominate. | Use a full date row with a descriptive accessible name. |
| F5 | P2 | 6 | RecordedMistake | The type disappears. | Retain it in the return area. |
| F6 | P2 | 3, 5, 10 | Resolve | The action appears to apply to the last date. | Show Mark resolved for the group and explain that dates stay. |
| F7 | P2 | 9 | Group error | Generic save error appears away from the action. | Attach a specific retry message to the group. |
