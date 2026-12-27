---
target: Quran vocabulary reader, word details, learned library, chapter browse and search
p3_count: 2
url: "https://usmaanalii.github.io/personal-tools/quran-vocabulary-tracker/"
pr:
title: "Quran vocabulary reader · Prototype"
total_score: 29
max_score: 40
na_heuristics:
p0_count: 0
p1_count: 0
p2_count: 2
heuristics: [{"n":1,"score":3},{"n":2,"score":4},{"n":3,"score":3},{"n":4,"score":3},{"n":5,"score":3},{"n":6,"score":2},{"n":7,"score":3},{"n":8,"score":3},{"n":9,"score":3},{"n":10,"score":2}]
target_identity: "repo:apps/prototype/quran-vocabulary-tracker"
timestamp: 2026-12-22T11-10-53Z
slug: quran-vocabulary-tracker
---
# Quran vocabulary reading and learning

Method: dual-agent (independent qualitative assessment and technical detector).

Qualitative Impeccable critique of the released vocabulary journeys at [172d52d](https://github.com/usmaanalii/personal-tools/commit/172d52d9a9f092b7550f009937145aae8d437f6b). Assessed public guest routes and the shipped Storybook's sample library in Chromium 159.0.8154.113 at 390 × 844 and 844 × 390 CSS pixels. Looked at reading page 19, same-word lookup at 2:125:20, reference Find, direct search, chapter browsing, and guest, populated and By root library states. Evidence includes emulated touch viewports and desktop keyboard input. Timing on real networks, physical keyboards, zoom, and screen-reader announcements were outside this assessment.

## Design specificity

The print sets the composition. With controls closed, the canonical Arabic page dominates. With them open in portrait, the navigation and paging sit in separate bands outside the lines. The Arabic word stays dominant in the lookup, with the reference and translation source visible. The chapter index and root headings give Arabic its expected direction and visual priority.

## Design health

| # | Heuristic | Score | Observation |
|---|---|---|---|
| 1 | Visibility of system status | 3/4 | The page number, selected aayah, result-return control and grouped word counts tell readers where they are. The selected word is behind the portrait panel in the page 19 example. |
| 2 | Match with reader expectations | 4/4 | The Mushaf layout, Arabic-first chapters, original references, right-aligned Arabic roots and attributed English meanings suit the reading and study tasks. |
| 3 | User control and freedom | 3/4 | Close, Escape, Back to results and Reset give clear exits. Escape restored the word button and Back to results restored the reference query. The modal obscures part of the page during lookup. |
| 4 | Consistency and standards | 3/4 | The same control shapes and language carry through the reader and library. Search is an entry point, Find is the dialog title, and Search Quran repeats on the submit action. |
| 5 | Error prevention | 3/4 | Find gives a reference example and distinguishes an invalid reference before navigation. The chapter search has no equivalent example for supported number and name inputs. |
| 6 | Recognition rather than recall | 2/4 | The closed reader exposes a short cue for controls. Word lookup has no corresponding visible cue, and a compact occurrence citation has to be read as an action. |
| 7 | Flexibility and efficiency | 3/4 | Adjacent-word traversal, exact references, result return and three visible library orders shorten repeat tasks. Learned vocabulary is under More in the reader. |
| 8 | Aesthetic and minimalist design | 3/4 | Reader chrome recedes. The query submit and successful exact-reference result share primary emphasis and touch vertically. |
| 9 | Error recovery | 3/4 | Invalid reference input stayed available for revision. Library fixtures distinguish missing roots from temporary annotation failure. |
| 10 | Help and documentation | 2/4 | The reference hint helps at the point of search. First-use word selection and Browse input formats rely on discovery. |
| | **Total** | **29/40** | **Good** within the observed scope. |

## Strengths

- The landscape edge panel left the selected Arabic word visible, and its learning action and word navigation fit in the same viewport.
- Find took the example query to 1:3 and restored it through Back to results at both viewport sizes.
- The library gave grouping a permanent position above the list. In the root fixture, the Arabic heading and count had distinct positions, with separate groups for missing and temporarily unavailable annotations.

## Findings

| ID | Severity | Heuristics | Where | Observed impact | Improvement |
|---|---|---|---|---|---|
| R1 | P2 | 1, 3 | Word lookup at 390 × 844 | The panel covers the selected line on page 19. The word and reference remain visible in the panel, but reading back the surrounding Arabic requires dismissal. | Check whether scrolling the page as a whole can reveal selection while preserving canonical lines and the return position. Suggested command is /impeccable adapt. |
| R2 | P2 | 6, 10 | Focused reader before first selection | The only visible affordance near the page is Show page controls. A first-time reader has to discover that words can be selected. | Add a brief word-lookup cue near the existing control cue, without changing the printed page. Suggested command is /impeccable clarify. |
| R3 | P3 | 4, 8 | Exact-reference Find | Search Quran and Open 1:3 in the reader are adjacent filled buttons. After a result exists, the previous action competes with the next action. | Put spacing between the actions and give the result the stronger treatment. Suggested command is /impeccable layout. |
| R4 | P3 | 5, 6, 10 | Chapter browse and library | The chapter field labels the task without showing what format to type. Occurrence links such as 1:2, page 1 use the locator as the action label. | Add a short chapter search example and make the occurrence destination explicit without losing the reference. Suggested command is /impeccable clarify. |

## Reading journeys

For a first-time guest, the large Arabic page is visually inviting, but the lack of a word-lookup cue leaves the primary study action to discovery. A mobile reader can close the panel or traverse nearby words from the bottom edge, although the modal hides the line in the dense portrait example. A keyboard reader can reopen controls and dismiss word details with focus returning to the same word in the browser checks. The interaction with a screen reader or mobile keyboard requires separate evidence.

The scores reflect observed UX on the scoped journeys. They do not establish user satisfaction or accessibility conformance.

## Deterministic scan

Impeccable engine 0.1.51 found zero source matches. The independent browser scan found one mobile guest-library line wrap and zero patterns in the other ten states. Its portrait geometry confirmed R1. The scan used Chrome at 390 × 844 and 1280 × 900, with an additional 844 × 390 word panel. It used local production assets and synthetic chapter data.

## Since the baseline

| Baseline finding | Status | Evidence |
|---|---|---|
| F1 · Reading context during lookup | Partly fixed | The panel preserves surrounding print, but covers the selected line in the dense portrait example. Landscape leaves the selected word visible. |
| F2 · Learning action in short landscape | Fixed | The learning and navigation controls fit in the tested edge panel. |
| F3 · Word lookup discovery | Still open | The reader hints at page controls but has no visible first-use cue for selecting a word. |
| F4 · Controls and paging | Fixed | Browse, Search and More sit apart from the single paging row. |
| F5 · Library controls crowding results | Partly fixed | Grouping and Reset are visible. The expanded advanced-filter layout was outside the new captures. |
| F6 · Original occurrence label | Still open | The linked reference remains visible and functional. Its label is still the location alone. |
| F7 · Keyword examples and recovery | Partly fixed | Find retains the query and offers invalid-reference guidance. The example still uses a numeric reference. |
| F8 · Browse input discovery | Partly fixed | The index is Arabic-first. The field still lacks input examples. |

The 4.13.16 baseline critique scored 27/40 and the final critique scored 29/40. Both apply the ten heuristics. The captured journeys and viewport sizes overlap, with changes in panel, search and library states and independent reviewers. Read the finding-level evidence for the effect of a particular change.
