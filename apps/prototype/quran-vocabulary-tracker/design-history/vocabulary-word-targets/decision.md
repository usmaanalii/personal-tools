# Word targeting on narrow screens

The smallest word target on the first page of the Quran vocabulary reader measured 18.8 CSS pixels at 390 × 844. This can make the start of a word lookup harder on a phone. The target needs to preserve the canonical Mushaf lines, glyph placement and reading order.

## Alternatives

- Keep direct selection and use the existing previous and next word controls after opening the dialog. This preserves the reading surface and leaves initial selection dependent on the size of individual words.
- Explore more forgiving touch hit areas without moving the word positions. This needs a dense-page trial because adjacent words can compete for the same area.
- Explore opening word navigation from a separate control. This adds a way to start without tapping Arabic text and adds a step for readers who know the exact word.

## Decision and evidence

The direction is proposed. Owner review, alternative mockups and final verification were pending at the time of the audit. The audit records the shipped baseline and its limits. Its local captures show the default Read view and first word’s detail dialog. The audit used a link to the live prototype because publication permission for the QPC V2 font and English word-by-word translation had yet to be confirmed.

[Open page 1 in the Quran vocabulary reader](https://usmaanalii.github.io/personal-tools/quran-vocabulary-tracker/?page=1&view=read) · [QPC V2 Font](https://qul.tarteel.ai/resources/font/qpc-v2-font) · [Word-by-word translation](https://qul.tarteel.ai/resources/translation/english-word-by-word-translation)

## 2026-12-21 · Touch selection exploration

The owner requested an Impeccable adaptation of the page 1 word selection, with other pages included to test how different Quran content affects targeting. The experiment used [Impeccable adapt 4.13.16](https://github.com/pbakaus/impeccable/blob/46fe6de8d5e75961bf8c950f2b6126ca9044c7a6/plugin/skills/impeccable/reference/adapt.md) (engine 0.1.51). The earlier page 1 audit remains the baseline.

Playwright loaded the Read view from source revision `211b09b8bbd8486f249a8012223f8fdea9523363` in signed-out Chromium using local QUL assets with external requests blocked. The samples cover both opening pages, two full pages and the last page. At 390 × 844 CSS pixels after the page fonts loaded:

| Mushaf page | Word buttons | Narrowest word | Same-line gaps under 4 px |
| ----------- | -----------: | -------------: | ------------------------: |
| 1           |           29 |        18.8 px |                        19 |
| 2           |           36 |        10.9 px |                        27 |
| 19          |          146 |        13.7 px |                       126 |
| 394         |          133 |        13.0 px |                       113 |
| 604         |           58 |        12.3 px |                        40 |

- **Tap margin.** A tap just outside a word can open it when only one word is within the margin. The experiment used 3 px on each side and 4 px above and below. A direct hit still selects the word under the finger. There is little room to extend horizontal targets on dense lines, and a tap in an ambiguous gap still follows the existing page controls behaviour.
- **Browse words.** A separate 44 px-high button opens the first word on the page and reuses the existing Previous and Next controls. It takes more steps to reach a word deep in the page. The standalone button overlapped words on a dense page at 320 × 568, so the revised experiment put it in the existing page controls on pages 19, 394 and 604 at that width. Those controls cover part of the page while open.

The temporary variants ran on the same reader and left word positions, glyph order and box sizes intact. On all five pages at 390 × 844 and 320 × 568, the sampled near miss opened the same dialog as a direct tap on that word, and a direct tap on a neighbour still opened the neighbour. Browse words opened the first word, Next advanced, Escape returned focus to Browse words, and Enter reopened the dialog.

Matched 390 × 844 screenshots show the baseline Read view, direct-tap and near-miss Word details, and the Browse words entry and following word. The 320 × 568 captures show the compact placement in the page controls. The owner approved publishing two page 19 screenshots, one for each alternative. Physical touch and screen readers were outside this experiment. The design remains proposed.
