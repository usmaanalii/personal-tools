---
target: Quran vocabulary v2 independent design critique
p3_count: 0
url: "https://usmaanalii.github.io/personal-tools/quran-vocabulary-tracker/"
title: "Quran vocabulary"
total_score: 25
max_score: 40
na_heuristics:
p0_count: 0
p1_count: 4
p2_count: 6
heuristics: [{"n":1,"score":3},{"n":2,"score":3},{"n":3,"score":3},{"n":4,"score":2},{"n":5,"score":3},{"n":6,"score":1},{"n":7,"score":2},{"n":8,"score":3},{"n":9,"score":3},{"n":10,"score":2}]
target_identity: "repo:apps/prototype/quran-vocabulary-tracker"
timestamp: 2026-12-23T16-17-36Z
slug: quran-vocabulary-tracker
---
# Impeccable critique · Quran Vocabulary QA preview

Method: isolated design and detector assessments with a combined review of browser evidence. Impeccable 4.13.16. Reference source `ab6b9d47a0c65b806218a7b348402791f0b30c6a`. The deployed commit was not identified. Chrome 159.0.8154.113 with guest data and viewports of 390 × 844 and 1440 × 900 CSS px, plus targeted 320 × 568 and 844 × 390 checks.

## Design specificity

The reading canvas is recognisably about the Mushaf, and links to a specific word occurrence support returning to the exact Arabic. The general-purpose account and utility navigation settings make the vocabulary path harder to recognise than the reading task.

## Heuristic score

| # | Heuristic | Score | Evidence and improvement |
|---|---|---:|---|
| 1 | Visibility of system status | 3 | Reference and meaning are clear inside lookup. Keep the selected line visible so page and panel agree. |
| 2 | Match between system and real world | 3 | Canonical page and chapter names are familiar. Explain the outcome of signing in and recording a word. |
| 3 | User control and freedom | 3 | Closing lookup restores the word in observed cases. Keep paging controls accessible and offer explicit reading focus. |
| 4 | Consistency and standards | 2 | Find, Browse and direct destinations expose different shells and labels. Share the navigation model. |
| 5 | Error prevention | 3 | Direct linked word selection and visible Close help orient readers. Dense targets make a neighbouring word easy to pick. |
| 6 | Recognition rather than recall | 1 | A guest must infer tap-to-look-up. Vocabulary is two controls deep. Show both tasks in the reading interface. |
| 7 | Flexibility and efficiency | 2 | Linear traversal is expensive on dense pages. Provide a word-selection alternative and direct page controls. |
| 8 | Aesthetic and minimalist design | 3 | The Arabic leads when the reader is still. Reduce competition among six actions inside lookup. |
| 9 | Error diagnosis and recovery | 3 | Reference search gives a working success path. Score is provisional because failed and partial results were not exercised. |
| 10 | Help and documentation | 2 | Labels help once controls are open. Add a lightweight cue at the first lookup and explain how to build the vocabulary list. |
| | **Total** | **25/40** | **Acceptable within the guest scope.** |

## Reading journeys and cognitive load

A first-time guest reaches the Qur’an immediately. “Show page controls” is the only visible cue about what to do. The first successful gloss is the strongest moment. The reader loses that continuity when the source line sits under the panel. One-handed reading makes the path through More hard to find. Keyboard activation and Escape work, with repeatable focus return. The 146 sequential buttons on dense page 19 slow movement between reading and navigation.

Word lookup asks readers to relate Arabic, reference and meaning. That effort supports learning. Hunting for More and remembering the hidden source line adds effort without helping the task. During lookup, close, source, sign-in, search and both word navigation buttons compete with the gloss. The panel exceeds four visible choices regardless of what the reader intended to do next.

## All findings

| ID | P | H | Where | What | Fix |
|---|---|---|---|---|---|
| F1 | P1 | 6, 10 | Guest reader | No visible word-lookup cue or product context. | Put a single cue beside the Quran and keep a compact labelled shell. |
| F2 | P1 | 6, 7 | Reader > Show page controls > More | Vocabulary is hidden behind two disclosure steps. | Give Vocabulary a direct destination. |
| F3 | P1 | 1, 3 | Phone and landscape word panel | The panel covers selected words in tested page 19 positions. | Keep the selected line visible and reserve space for meaning. |
| F4 | P2 | 8 | Word details | Multiple strong actions compete with the gloss. | Use one clearly ranked action and disclose attribution or grammar when needed. |
| F5 | P2 | 2, 10 | Guest word panel | “Sign in to learn” does not explain what signing in enables. | Name the saved state and the return to the word. |
| F6 | P1 | 5, 7 | Dense page 19 | Linear interaction exposes 146 sequential word buttons. ArrowLeft did not move between them in the observed path. | Provide an accessible aayah and word navigator. |
| F7 | P2 | 4 | Direct chapter index and in-reader Find | Direct routes expose different shells and labels. | Use the same Find navigation and preserve deep links. |
| F8 | P2 | 2, 10 | Guest Library | Duplicate sign-in prompts and little guidance about recording a word. | Explain the first known-word action and offer a return path. |
| F9 | P2 | 3, 7 | Reader paging | Page navigation stays hidden until controls are shown. | Keep labelled paging and location visible in ordinary reading. |
| F10 | P2 | 6, 10 | Search Quran | The hint foregrounds references over English and Arabic. | Show supported inputs together and keep the query across result states. |

## Detector synthesis

The detector returned zero source and guest-reader findings with one line-wrap advisory on the guest library among secondary scans. The dominant issues came from the independent experience review and live measurements. The technical audit corroborated keyboard density and added covering controls and exact target geometry. The one-word wrap was not treated as a user-impacting problem. See the technical audit in the evidence appendix.

## Since the prior design decision

The 22 December critique recorded selected-line occlusion and the hidden word affordance. This independent run observed both. The served guest deployment and previous local fixture have different evidence scopes. Direct score comparison would imply more than the reviewed samples support.

## Questions for the design review

How much navigation should stay visible while reading? Should the aayah layout be a baseline equivalent for larger targets and assistive technology? Should Vocabulary v2 include a finite recall session alongside known-word tracking?
