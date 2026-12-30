---
target: Hifz Revision Planner
p3_count: 1
url: 
pr: 310
title: "Hifz Revision Planner · Prototype"
total_score: 26
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 6
p2_count: 9
heuristics: [{"n":1,"score":2},{"n":2,"score":3},{"n":3,"score":2},{"n":4,"score":3},{"n":5,"score":2},{"n":6,"score":2},{"n":7,"score":3},{"n":8,"score":3},{"n":9,"score":3},{"n":10,"score":3}]
target_identity: "file:/workspace/personal-tools/apps/prototype/hifz-revision-planner"
timestamp: 2026-12-30T13-28-53Z
slug: hifz-revision-planner
---
# Hifz Revision Planner · Design critique

Independent visual review and detector review of A1–D4 on PR #310 at e7cb9899. The unimplemented Completed today proposal is outside the score.

## Design health score

| Heuristic | Score | Findings for the next point |
| --- | --- | --- |
| Status visibility | 2 | F1, F2, F6 |
| Real-world match | 3 | F3, F13 |
| User control | 2 | F4, F7 |
| Consistency | 3 | F3, F14 |
| Error prevention | 2 | F4, F5, F7 |
| Recognition | 2 | F8, F9 |
| Efficiency | 3 | F8, F10 |
| Visual simplicity | 3 | F1, F11 |
| Recovery | 3 | F5, F12 |
| Help | 3 | F7, F13 |
| Total | 26/40 | Acceptable |

The exercise book is specific to Qur’an revision. Preserve the printed page number and Arabic preview, individually marked words grouped by aayah and dated practice separate from scheduled work. Correcting a reading takes too much effort. The expanded result offers seven actions and the learner has to remember which reading just disappeared.

## Priority issues

A synthetic save of page 285 with three mistakes advanced to page 289. The count changed, but no visible confirmation named page 285. All pages showed an overdue reading on 23 December while details showed the next one on 25 December. Keep the next task visible and make the last save easy to check. Protect corrections before simplifying secondary views.

## All findings

Locations are relative to the Hifz route. F1 and F3 were reproduced in Chromium. F2, F4, F5 and F7 include source-level findings. Verify interrupted saves on device before release.

| ID | P | H | Where | What | Fix |
| --- | --- | --- | --- | --- | --- |
| F1 | P1 | 1,8 | account-book.tsx 281, calendar/weekly-calendar.tsx 117, reading-results.tsx 248 | Saving changes sections without naming the saved reading in view. | Announce the saved page and count with Edit. Preserve disclosure state. |
| F2 | P1 | 1,2 | recitations.tsx 123 | Catch-up work grows the scheduled total. | Fix the fraction to items due today. Count actual completions separately. |
| F3 | P1 | 2,4 | calendar/progression.tsx 240,413 | Outstanding work disappears from page details. | Link to the overdue reading and show the next date separately. |
| F4 | P1 | 3,5 | screenshot-review.tsx 162,383 and reading-form.tsx 452 | New image appears with previous marks during replacement. | Preview proposed marks by aayah with Replace and Cancel. Keep the original draft until confirmation. |
| F5 | P1 | 5,9 | reading-form.tsx 271,303 | Submission resets the image before a save succeeds. | Keep the preview through failure and retry. |
| F6 | P2 | 1 | recitations.tsx 198 | The progress count is absent from the accessibility tree. | Expose the count and announce changes once. |
| F7 | P1 | 3,5,10 | reading-form.tsx 213,260,332,474 | Switching modes loses drafts. Saving a manual correction can clear saved word marks. | Preserve drafts. Confirm removal. Explain zero versus missing. |
| F8 | P2 | 6,7 | calendar/weekly-calendar.tsx 186 and calendar/progression.tsx 418 | Completed rows lead nowhere. | Open the corresponding reading and return focus to the row. |
| F9 | P2 | 6 | reading-results.tsx 161 | Multiple late readings can look identical. | Show the original due date and range when needed. |
| F10 | P2 | 7 | calendar/future.tsx 184 | A long forecast can push other sections out of reach. | Show the nearest dates first and group later dates by month. Retain Go to date. |
| F11 | P2 | 8 | marked-aayah.tsx, marked.png | An ellipsis can occupy its own line. | Keep it with the adjacent Arabic word and its diacritics. |
| F12 | P2 | 9 | recitation-time.tsx 129 | Empty time fields trigger an error on opening. | Validate after input and distinguish a missing period from an invalid date. |
| F13 | P2 | 2,10 | reading-form.tsx 101, practice.ts 23 | Mark grouping and history labels obscure how words count. | Explain adjacency and use Count separately. |
| F14 | P3 | 4 | recitation-book.css 25, readings.png | Dialog arrows differ from the book. | Match disclosure style across dialogs. |
| F15 | P2 | 2 | time-insights.tsx 234 | Same pages omits the unit in its comparison. | Say “Fewer mistakes on 4 pages”. |
| F16 | P2 | 6 | passage-history.tsx 54 | A later map insertion can leave the oldest mark type in the summary. | Show mixed types or identify the latest. Keep the dated breakdown. |

## Learner walkthroughs

A new learner cannot infer the difference between blank and zero. Someone interrupted on a phone can lose a draft. A keyboard or screen-reader user misses the hidden progress count. A returning learner catching up sees conflicting dates. A learner planning practice may mistake a historic mark type for the latest one.

## Proposal for review

A1.4 keeps the last save and Edit beside the next passage. A1.5 opens Completed today with one row per reading, including late work. Keep it collapsed while work remains and open it when the queue finishes. Show exact or approximate recitation time only when known. Preserve the queue position on return.

Use Impeccable clarify for dates and counts, harden for draft recovery, distill for history and polish after checking the approved changes. Would this let the learner correct the last reading without losing the next passage?
