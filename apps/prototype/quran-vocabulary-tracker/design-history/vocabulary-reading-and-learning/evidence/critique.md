---
target: Quran vocabulary reader, word details, learned library, Surah browse and search
p3_count: 0
pr:
title: "Quran vocabulary reader · Prototype"
total_score: 27
max_score: 40
na_heuristics:
p0_count: 0
p1_count: 2
p2_count: 6
heuristics: [{"n":1,"score":3},{"n":2,"score":3},{"n":3,"score":3},{"n":4,"score":3},{"n":5,"score":3},{"n":6,"score":2},{"n":7,"score":2},{"n":8,"score":3},{"n":9,"score":3},{"n":10,"score":2}]
target_identity: "repo:apps/prototype/quran-vocabulary-tracker"
timestamp: 2026-12-21T18-01-10Z
slug: quran-vocabulary-tracker
---
Method: dual-agent (A: critique_design · B: critique_detector)

## Design health

| Heuristic | Score | Next point |
|---|---:|---|
| Visibility of system status | 3/4 | F2. Keep the learning action visible in short landscape. |
| Match with reader expectations | 3/4 | F6, F8. Label the original-occurrence action and give a browse example. |
| User control and freedom | 3/4 | F1. Preserve context through lookup. |
| Consistency and standards | 3/4 | F4. Group the page controls by task. |
| Error prevention | 3/4 | F7, F8. Give examples of accepted inputs. |
| Recognition | 2/4 | F3, F5. Make word selection discoverable and show active filters. |
| Flexibility and efficiency | 2/4 | F1. Offer quick lookup in context. |
| Minimalist design | 3/4 | F4, F5. Reduce simultaneous controls. |
| Error recovery | 3/4 | F7. Guide recovery from unfamiliar queries or no results. |
| Help and documentation | 2/4 | F3, F7, F8. Provide short cues at the point of action. |
| **Total** | **27/40** | **Fair** |

## Overall impression

The canonical QUL page gives the reader a clear identity and a quiet default view. Opening a short gloss changes the entire visual context. Eight actions compete in the expanded guest controls and five inputs or selectors compete in the expanded library filters. Grouping and preserving position matter more than adding visual emphasis.

## Strengths

- The printed lines and Arabic shaping lead the reading view.
- The word, meaning and attribution have a readable hierarchy. Previous and Next stay at the edges.
- Escape restored focus to the selected word in both tested viewports. Arabic query input rendered RTL.

## All findings

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| F1 | P1 | H3, H7 | Word details | A short gloss hides the originating line. Readers must remember their place. | Compare a sheet and compact lookup with visible context. |
| F2 | P1 | H1 | Word details in landscape | The footer partly clips Sign in to learn at 844 × 390 until the reader scrolls. | Reserve space for the learning action and check short and long content. |
| F3 | P2 | H6, H10 | Reader entry | The controls hint gives no cue that words can be selected. | Show a short activation cue without changing the Mushaf. |
| F4 | P2 | H4, H8 | Reader controls | Eight actions compete and Previous and Next wrap apart on the phone. | Keep paging together and group destinations by task. |
| F5 | P2 | H6, H8 | Library filters | Opening five fields pushes most results below the first phone viewport. | Keep the active summary visible and move specialist filters to a secondary group. |
| F6 | P2 | H2 | Library result | The page reference leaves the destination implicit. | Label the action that opens the original occurrence. |
| F7 | P2 | H5, H9, H10 | Quran search | The example prioritises numeric lookup. | Give Arabic and English keyword examples and repeat them when useful for recovery. |
| F8 | P2 | H2, H5, H10 | Surah browse | The blank field gives no accepted input example. | Show Arabic, transliterated and numeric inputs. |

## Reader journeys

A first-time reader can overlook word selection and see only the numerical help in search. A reader operating one-handed reaches to the top to close the dialog and can miss the clipped learning action. Keyboard inspection found Escape and focus return working. Many word targets and tucked-away controls still increase discovery effort. Real-device and screen-reader behaviour remain open. The owner should decide whether short lookup needs the selected line or more of the page, and which action must remain visible in short landscape.

The independent detector found zero scoped source patterns and zero across ten overlay checks at 390 × 844 and 1280 × 900. The overlay rendered reader page 19, page 1 details, and the fixture library, browse and search stories. The qualitative assessment inspected the current reader and fixture states at 390 × 844 and 844 × 390. These heuristic scores describe the reviewed states. Physical devices, screen readers and live account behaviour were outside the run.
