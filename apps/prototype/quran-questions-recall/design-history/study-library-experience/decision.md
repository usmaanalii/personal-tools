# Revising from the Mushaf

**Accepted on 24 December 2026.** Usmaan chose Recall in Place as the primary Mushaf study flow, with Page Notes and Study Spread available alongside it. [Round 2 owner decision](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-study-library-experience--docs&viewMode=docs#decision-33069d9e-e991-4f23-af93-9e3ef33c79a2).

## Sequence · 29 December 2026

The **Sequence** and **Sequence Recall** stories for [#263](https://github.com/usmaanalii/personal-tools/issues/263) use a synthetic question spanning Maryam 64–66. The [Study cue](../../screenshots/sequence-study.png) starts on page 309. The first [reveal](../../screenshots/sequence-revealed.png) names page 310 and leaves the next opening covered. The [last reveal](../../screenshots/sequence-final.png) offers one rating for the sequence. Previous step sits on the right and Next step on the left.

Following the [Hybrid sequence](../hybrid-study/decision.md), the printed line stays in place while the learner checks one opening at a time. A single sequence skips the question selector so the rating fits at 320 px. Local Chromium checks at 320, 390 and 1280 px used simulated sign-in and storage. The [covered page](../../screenshots/sequence-covered.png) exposed six “Missing word” labels to assistive technology. Revealing the first opening left three. Spoken output and live account sync still need separate checks.

## Occurrences · 28 December 2026

For [#262](https://github.com/usmaanalii/personal-tools/issues/262), the **Occurrences** story follows the hybrid walkthrough. One marked Arabic context opens first. After QA, the owner chose Previous on the left and Next on the right for these match controls. The Arabic context keeps its right-to-left reading order. Expanding [all three contexts](../../screenshots/occurrences.png) preserves the [selected match](../../screenshots/occurrence-selected.png).

**Occurrence Recall** keeps the existing phone sheet and desktop side panel. Starting from any of the three aayaat on page 288 [covers all three words](../../screenshots/occurrence-recall.png). The [reveal](../../screenshots/occurrence-reveal.png) explains which two open an aayah. Unlike the two independent prompts on 2:58, these three locations share one rating.

On the local Chromium build at 320 × 568, 390 × 844 and 1280 × 844, all 126 word glyphs kept their relative positions through reveal. Simulated sign-in and storage let us check reload, focus and the single local rating. Storybook exposed three “Missing word” cues in the accessibility tree. Spoken output and live sync still need separate checks.

## One at a time · 28 December 2026

For [#261](https://github.com/usmaanalii/personal-tools/issues/261), the **One At A Time** story pairs the existing 2:58 comparison with a synthetic commentary. The single prompt in **Reading Comparison** becomes two choices. A tick and the active word numbers identify the selected question. An outline marks its covered words on the printed lines. The phone sheet keeps **Study** beside the reading and reveal actions at 320 px. On desktop the choices sit beside the page.

Compare the [covered page](../../screenshots/one-at-a-time.png), [order reveal](../../screenshots/order-reveal.png) and [explanation reveal](../../screenshots/explanation-reveal.png). In local Chromium at 320 × 568, 390 × 844 and 1440 × 900, the first printed page and first dialog frame each had seven missing words. Glyph positions relative to the page stayed fixed in both directions. Keyboard navigation and the accessibility tree were checked. Spoken output still needs a screen reader.

The story leaves ratings unsaved. In the built reader with simulated sign-in and question storage, each run added one local review for the selected ID. The second entry into 2:58, through 7:161, also needs the explanation masks before showing the page.

## Direct recall · 28 December 2026

For [#260](https://github.com/usmaanalii/personal-tools/issues/260), the **Reading Comparison** story adds **Recall 2:58** beside **Compare 2:58**. The learner can start with the prompt before opening any study material. As in Recall in Place, the covered glyphs keep their space. The direct answer can also occur outside the saved excerpt, as it does on page 9 in the sample. The reader covers that phrase in both linked aayahs.

Local Chromium checks at 320 × 568, 390 × 844 and 1440 × 900 used synthetic data and the QUL 1405H page fonts. The first frame of page 171 showed three covered words. Glyph positions relative to each page stayed fixed through reveal. The accessibility tree exposed “Missing word” before reveal. The built reader restored focus and scroll position from both starting pages after a switch. These checks used simulated sign-in and did not test spoken screen-reader output.

## Reading a comparison · 28 December 2026

The **Reading Comparison** story under **Prototypes → Quran Questions & Recall** combines the Page Notes entry point with the two excerpts from Study Spread. The cue sits outside the printed lines. Phones keep the selected line above a scrollable sheet. Wide screens give the answer its own column. The first reference appears on the right in the controls and its excerpt comes first in the text.

For [#259](https://github.com/usmaanalii/personal-tools/issues/259), a local Chromium check used a synthetic Arabic question and the verified QUL 1405H excerpts on pages 9 and 171. At 320 × 568, 390 × 844 and 1440 × 900 CSS pixels, each glyph kept its position relative to the page as the comparison opened and closed. Switching passages and expanding the evidence kept the highlighted line visible. Touch close and Escape returned focus to the starting cue. These checks used an emulated phone viewport and a desktop viewport.

## Round 2 · Recall in Place

Start practice from the Mushaf page. The missing phrase keeps its place on the printed line while it is hidden. Reveal it in place, then return to reading or compare the openings of Ṭā Hā 118 and 119. Page Notes is a secondary way to reach saved questions. Study Spread pairs the openings with the phrases that follow and keeps the source one tap away.

{{evidence: recall-in-place, page-notes, study-spread}}

The comparison round explored Study Spread, Page Notes and Recall in Place as separate drafts. The current proposal leads with recall and keeps the other two ideas available for study. The drafts drew on tap-to-discover reading tools in [Quran for Android](https://play.google.com/store/apps/details?id=com.quran.labs.androidquran), aayah-level study in [Quran.com](https://quran.com/en/product-updates/new-study-mode-on-quran-com) and [Tarteel’s hide-ayah control](https://support.tarteel.ai/en/articles/12414416-hide-ayahs). The interface was drawn independently.

These images are mockup captures. In a 390 × 844 CSS px Chrome viewport, the page bounds stayed fixed when the phrase was hidden. Reveal restored the phrase, Done returned focus to the practice button, and both the notes and recall paths reached the comparison. The captures used Playwright with a standalone preview of the reviewed draft. Physical-phone learner outcomes are pending.

## Round 1 · Original Study Library concepts

Issue #216 began with three independent designs. Each uses study-specific controls, styling and page composition. They share synthetic learning records and the bundled QUL text, verified page fonts and layout measurements. There was no Study Library on the starting revision. Modern Minimal is the first rendered comparison reference.

{{evidence: modern-phone, classical-phone, connected-phone}}

## What the examples cover

| Synthetic example             | What it tests                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Luqmān 13                     | Retrieve an earlier explanation from “Luqman advice” or the fragment وصية.                                                                        |
| Ṭā Hā 111–112                 | Keep the remembered Maryam reference and هضما visible alongside the confirmed passage and هَضۡمٗا. Search by either wording after confirming import. |
| Al-Fatḥ 1 and 2               | Give the follow-up its own title, keep its parent reachable and select either occurrence on the shared page.                                      |
| Ṭā Hā 118–119                 | Find the difference in the two openings, compare dense and visual formats, and distinguish checked QUL wording from a named, unchecked reference. |
| Maryam 65–66                  | Hide and reveal the missing transition in a right-to-left sequence. Open the original passage from recall.                                        |
| Maryam mistake history        | Show the same skipped opening word on two dated observations. The two dates represent separate events.                                            |
| Unanswered Ṭā Hā 119 question | Show a saved question awaiting review. Capture a new question from a word or leave it unlinked from Library.                                      |

A question needs a title. The answer, attachment, remembered search terms, parent and line cue are optional. Imported answers carry an explicit confirmed occurrence. The second edition sample is available for page 320. Other occurrences show that the alternate sample is unavailable. QUL verifies the exact text and position used by the examples. No consultation of the named dictionary or scholarly verification is implied.

## Comparison protocol

Open each concept directly in the Storybook iframe and refresh. Start from QUL page 320 with the same two saved questions at 320 × 568, 390 × 844 and 1280 × 900 CSS px. Use Tab and Enter to open the comparison, return to the same cue and check scroll position. From the question, open its exact occurrence, switch layout, switch back and return to the question. Search for “Luqman advice”, recover the corrected import using “Maryam هضما”, browse to Al-Fatḥ 2, reveal the Maryam transition, and capture from تَظۡمَؤُاْ.

Compare the dense and visual formats using the same three prompts.

1. Which opening goes with hunger, and which goes with thirst?
2. After سَمِيّٗا, what is the missing first word of the next aayah?
3. Where can you see what text source was checked, and what was only named?

The paired rows make both openings and their next phrases visible together. The recall sequence removes the middle step until it is revealed. Both answer formats use the same source disclosure. On the 390 × 844 phone the visual format moved the source link 42–43 CSS px higher in the document. On desktop it moved the link 32–33 CSS px lower. The disclosure took one activation in both formats. Browser assertions checked that both differences, the missing and revealed step, and the checked source were accessible. They cannot measure unaided recognition, recall accuracy or how quickly a person finds them.

{{evidence: visual-phone}}

## Browser observations

The table measures the sheet width and the portion of the sheet visible at initial scroll, before opening any controls. The cue column says whether the first cue was fully inside the initial viewport.

| Concept             | Viewport   | Sheet width | Sheet visible | Cue in initial viewport |
| ------------------- | ---------- | ----------: | ------------: | ----------------------- |
| Modern Minimal      | 320 × 568  |      298 px |        297 px | No                      |
| Modern Minimal      | 390 × 844  |      368 px |        625 px | No                      |
| Modern Minimal      | 1280 × 900 |      402 px |        638 px | No                      |
| Classical Study     | 320 × 568  |      234 px |        295 px | Yes                     |
| Classical Study     | 390 × 844  |      304 px |        555 px | Yes                     |
| Classical Study     | 1280 × 900 |      402 px |        636 px | Yes                     |
| Connected Knowledge | 320 × 568  |      298 px |        124 px | Yes                     |
| Connected Knowledge | 390 × 844  |      368 px |        452 px | Yes                     |
| Connected Knowledge | 1280 × 900 |      402 px |        638 px | Yes                     |

Modern Minimal uses one extra activation to show the on-demand list. Its page cue was below the fold at all three sizes. Classical Study brought the note control into view on all three sizes, at a cost of 64 CSS px of sheet width on both phones. The line labels and the full Arabic question are both available to keyboard and assistive-technology users. Connected Knowledge also showed the first linked question at all sizes. On phones the links sit above the sheet, reducing the immediately visible page height while retaining the wider Arabic.

The first cue was six Tab presses from the initial document in each design. Keyboard activation opened the answer, and returning restored focus to the same cue and the same measured scroll position. The alternate layout used a synthetic Foundation adapter response and the bundled QUL glyphs. On return to QUL, the highlighted occurrence had the same normalized position inside the sheet. This demonstrates the interaction path. It leaves correspondence with independently sourced 1441H page images and fonts unverified.

All three routes retrieved the intended records, opened Al-Fatḥ 2 at word 48:2:1, and revealed the expected Maryam step. Capture took four steps after reaching the reader: enter capture mode, select a word, enter the question and save. Scripted runs took 96–98 ms for those actions, including instantaneous text entry. The 15-second learner target still needs a timed trial on a phone.

Keyboard, mixed-direction text, direct open and refresh, and the four lookup-state stories were exercised in Chromium. The failure story recovered through Retry lookup with focus returned to the page heading. The search field fit at 200% root text size and remained reachable in a 390 × 440 reduced viewport. That viewport simulates less available height. The system keyboard and assistive-technology announcements still need a physical phone check. Axe WCAG 2/2.1 A and AA checks on the initial reader reported zero violations at the nine concept and viewport pairings. This is an automated scan of the reader state.

## Round 1 publication and open questions

Usmaan selected Modern Minimal from the original concepts. Round 2 records the current design direction. The remaining questions from Round 1 are whether readers notice the on-demand cue, whether the narrower margin layout stays comfortable on the smallest phone, and whether visible links are worth the space they take above the page. [Round 1 owner decision](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-study-library-experience--docs&viewMode=docs#decision-c80c7342-8703-490b-9e5d-598cc120204b).

The three captures above preserve the original layouts with synthetic notes and bundled QUL pages. The current Study Library stories show the saved questions list while it loads, when it is empty and when loading fails. The guest view shows how to sign in from the Mushaf.
