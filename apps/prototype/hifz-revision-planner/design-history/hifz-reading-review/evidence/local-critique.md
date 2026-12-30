---
title: "Hifz Revision Planner · Prototype"
target: Hifz Revision Planner
total_score: 31
max_score: 40
p0_count: 0
p1_count: 0
p2_count: 3
p3_count: 0
pr: 310
url: 
na_heuristics: 
heuristics: [{"n":1,"score":3},{"n":2,"score":4},{"n":3,"score":3},{"n":4,"score":3},{"n":5,"score":3},{"n":6,"score":3},{"n":7,"score":3},{"n":8,"score":3},{"n":9,"score":3},{"n":10,"score":3}]
target_identity: "file:/workspace/personal-tools/apps/prototype/hifz-revision-planner"
timestamp: 2026-12-30T14-01-12Z
slug: hifz-revision-planner
---
# Hifz Revision Planner · Implementation review

Two independent assessments covered the local build for draft PR #310. The design reviewer examined 26 phone states with synthetic readings. The detector reviewer examined the source and six mobile states separately.

## Design health

| Heuristic | Score | Evidence |
| --- | --- | --- |
| Status visibility | 3 | Saving identifies a page and count. Unavailable Arabic still needs an explanation. |
| Real-world match | 4 | Catch-up readings keep their due dates and recitation dates separate. |
| Control | 3 | Replacement is reversible. The first pass hid a retained date when clearing a time. |
| Consistency | 3 | Dialog disclosures now match the book. The first pass restarted numbering after three dates. |
| Error prevention | 3 | A replacement shows its proposed marks. Saving just a count asks before removing marks. |
| Recognition | 3 | Dates and actions are easier to find. Historical word references still require interpretation. |
| Efficiency | 3 | The saved reading can be edited immediately. The first pass expanded manual entry prematurely. |
| Minimalism | 3 | One passage stays in view. Remaining queues open on demand. |
| Recovery | 3 | The screenshot survives a failed save. Missing word data could offer a retry. |
| Help | 3 | Grouping is explained in context. The empty enrolment form gives little guidance. |

The independent review scored 31/40, up from 26/40. It preceded the last polish pass. No additional points were assigned afterwards.

## Findings addressed during polish

Clearing a time now keeps an earlier date visible. An earlier reading can also be dated without assigning an exact time or period. Existing marks take priority over the collapsed manual word form. The example reference follows the passage. The first visible forecast gap is measured from today and later numbering starts at four. The overdue link has an underline and accent colour.

## Remaining findings for separate consideration

| ID | P | H | Where | What | Fix |
| --- | --- | --- | --- | --- | --- |
| R1 | P2 | 6 | passage-history.tsx | A dated breakdown uses numeric word references. | Pair the reference with the corresponding Arabic word. |
| R2 | P2 | 1,9 | marked-aayah.tsx | A reference looks the same while loading or when unavailable. | Distinguish loading from failure and offer a retry. |
| R3 | P2 | 10 | enrolment | The page range is present only in field constraints. | Explain the 1–604 range and the proposed passage. |

## Detector and interaction evidence

The source scan covered 41 markup files. The single accent warning refers to a meaningful underline on an Arabic word. Preserve that distinction. The overlay ran at 390 × 844 on Today, manual entry, Completed today, results, All pages and New page. Four repeated type hierarchy warnings overlooked the heading size and weight. All six states fit without horizontal overflow. The earlier placeholder warnings were absent. The 3.3 px optical inset at the logo is negligible.

A learner checking a save now has an immediate correction path. A learner returning after prayer can open the completed list without leaving the queue. Tracing a particular recurring word through past readings still takes more effort.
