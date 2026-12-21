# Word targeting on narrow screens

The smallest word target on the first page of the Quran vocabulary reader measured 18.8 CSS pixels at 390 × 844. This can make the start of a word lookup harder on a phone. The target needs to preserve the canonical Mushaf lines, glyph placement and reading order.

## Alternatives

- Keep direct selection and use the existing previous and next word controls after opening the dialog. This preserves the reading surface and leaves initial selection dependent on the size of individual words.
- Explore more forgiving touch hit areas without moving the word positions. This needs a dense-page trial because adjacent words can compete for the same area.
- Explore opening word navigation from a separate control. This adds a way to start without tapping Arabic text and adds a step for readers who know the exact word.

## Decision and evidence

The direction is proposed. Owner review, alternative mockups and final verification are pending. The audit records the shipped baseline and its limits. The local captures show the default Read view and first word’s detail dialog. The QPC V2 font and English word-by-word translation have unconfirmed licences in QUL, so the catalogue uses a link to the live prototype for visual context.

[Open page 1 in the Quran vocabulary reader](https://usmaanalii.github.io/personal-tools/quran-vocabulary/?page=1&view=read) · [QPC V2 Font](https://qul.tarteel.ai/resources/font/qpc-v2-font) · [Word-by-word translation](https://qul.tarteel.ai/resources/translation/english-word-by-word-translation)
