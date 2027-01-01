# Study and recall from the Mushaf

**Approved direction · Hybrid, 27 December 2026.** The reader should be able to finish a page without opening a tool. Selecting a word replaces the navigation row with actions for that word. One match fits beside the page. A list of matches gets its own screen.

Use the [delivery order and decisions](https://github.com/usmaanalii/personal-tools/issues/257#hybrid-redesign-order) and the [redesign tickets](https://github.com/usmaanalii/personal-tools/milestone/4) for scope. Start with D1–D3. The [earlier Recall in Place decision](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-study-library-experience--docs&viewMode=docs) explains the existing behaviour. The boards below show the intended design. Each section calls out where the later walkthrough changed an interaction.

**The generated Arabic, aayah numbers and dates contain illustrative examples and errors.** Use the selected edition for every word, glyph, position and reference. Never transcribe a board into a fixture. The boards document design intent. They do not establish what has shipped.

## D1 Reader and navigation

[#276](https://github.com/usmaanalii/personal-tools/issues/276) · [Read, select and discover](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/reader.jpg) · [Study menu](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/library.jpg)

Open page 121. Search, a centred page number and the menu share a compact bottom row. Use warm ivory, near-black Arabic and burnt sienna controls. A large heading or permanent sign-in message would displace the text. Put sign-in and reading settings within reach through the menu. Hide the logo with the controls.

Toggle controls twice, jump to a page and return. The text stays still. Next page sits on the left, Previous on the right. Swipe right to advance where swiping is supported. Keep Strict Mushaf line breaks and the reader’s chosen Adaptive size. After zooming, a tap still selects the intended word. Apply the palette only to this prototype.

### Page 121 in the reader

Compare the left panel of **Hybrid · Reading and discovery** with the [Signed Out story on page 121](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--signed-out&viewMode=story&page=121). The captures use the QUL 1405H font and printed lines. The ivory background (#fdf7eb), ink (#191410) and sienna controls (#893615) apply only to Questions & Recall. The row adds two 44 px page turns for people who do not swipe. Its space stays reserved when the controls and logo disappear so the words stay in place.

{{evidence: reader, d1-after-390, d1-hidden}}

The **Navigation and Library** board shows a full screen. On phones, Study opens in the shared menu over the passage. Reading settings temporarily replaces the study links so Done fits at 320 px. Guests can sign in here. The signed-in example uses a synthetic account.

{{evidence: library, d1-menu}}

### Before and after

In Chromium at 390 × 844 px the printed page started 96 px down for a guest and 264 px down when signed in. Both now start 39 px down and use the full 390 px width, up from 358 px. The resting views matched pixel for pixel for both account states at each width. Each group shows the guest and signed-in baselines followed by the shared result. The screenshots document the local #276 build. The earlier design rounds remain below.

{{evidence: d1-before-guest-320, d1-before-320, d1-after-320}}

{{evidence: d1-before-guest-390, d1-before-390, d1-after-390}}

{{evidence: d1-before-guest-1440, d1-before-1440, d1-after-1440}}

## D2 Word actions and study

[#277](https://github.com/usmaanalii/personal-tools/issues/277) · [Selection and preview](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/reader.jpg) · [Corrections and practice](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/answers.jpg)

Select a word. Apricot tint and an underline mark the exact span. Find similar, Ask, more actions and close replace the resting row. Find similar opens one match, sized to its contents. Ask carries the selected passage into D6. Close returns focus to the word. Keep the selected line visible above a compact sheet on phones or beside a panel on desktop.

**Mushaf walkthrough.** On page 9, a marked aayah or count opens the prompts for 2:58. Choose Study to see one short answer. Reveal the memory aid, explanation, sources or original separately. Return to the same line. A page remains readable during [loading](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--loading&viewMode=story) and with [no questions](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--empty&viewMode=story). A [failed lookup](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--failure&viewMode=story) offers retry. Do not present a failed search as an empty result.

**Hybrid walkthrough.** Study, explore, practise and reveal each of these question types.

| Type                                                                                                                                             | Study                                                                                             | Recall                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Comparison · [#259](https://github.com/usmaanalii/personal-tools/issues/259) and [#260](https://github.com/usmaanalii/personal-tools/issues/260) | Enter at 2:58 or 7:161. Pair the excerpts and show the changed order.                             | Cover the relevant words in both passages. A detour to the other passage keeps the same prompt.               |
| Explanation · [#261](https://github.com/usmaanalii/personal-tools/issues/261)                                                                    | Show the selected expression and a concise explanation. Offer linguistic detail separately.       | Ask for the meaning without giving away the comparison on the same aayah.                                     |
| Occurrences · [#262](https://github.com/usmaanalii/personal-tools/issues/262)                                                                    | Step through a phrase in 17:61–63 or expand all matches. Keep scope and partial coverage visible. | Cover each verified occurrence. Previous match is on the left and Next match on the right, unlike page turns. |
| Sequence · [#263](https://github.com/usmaanalii/personal-tools/issues/263)                                                                       | Show an ordered passage with the transition in context.                                           | Cue the ending, reveal only the next opening and leave later openings covered.                                |

Compare the existing [reading comparison](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--reading-comparison&viewMode=story), [occurrences](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--occurrences&viewMode=story) and [occurrence recall](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--occurrence-recall&viewMode=story) stories. These are starting points for the redesign.

### D2 reader and word study

Start the **Word Study** story on QUL 1405H page 9. Select **ٱلۡبَابَ** in 2:58. **Find similar** opens 4:154. Close it, select the word again and choose **More actions → Study**. Expand **Memory aid**. The story uses one synthetic comparison and guest account controls. Use the signed-in prototype to write a question or record a mistake.

Compare the middle and right panels of **Read, select and discover** with the selected word and first match. The reader keeps the printed glyphs in place and uses D1’s ivory, ink and burnt sienna. The apricot tint and underline mark the exact word. The preview takes only the space its contents need. On a phone it opens opposite the selected line. On desktop it sits to the right. Match arrows run from Previous on the left to Next on the right. Page arrows follow Arabic reading order.

{{evidence: reader, d2-selected-390, d2-preview-390}}

{{evidence: d2-selected-320, d2-preview-320}}

{{evidence: d2-selected-1440, d2-preview-1440}}

Compare **Corrected answer, comparison and quiz** with the first difference and the expanded memory aid. The sheet shows one saved answer. It keeps qualifications and linked corrections visible and folds longer material into disclosures. The sample uses verified excerpts from 2:58 and 7:161. Expanding the answer scrolls inside the sheet.

{{evidence: answers, d2-short-390, d2-expanded-390}}

{{evidence: d2-short-320, d2-expanded-320}}

{{evidence: d2-short-1440, d2-expanded-1440}}

### Where the reader ends

Compare the left panel of **Read, select and discover** with the signed-in pages before and after #277. The old pages continued past navigation. The new pages end at the bar, even with saved prompts. **Page menu → Compare and recall** opens the references above the bar. At 320 px each action appears once and the individual buttons keep names such as “Recall 19:65”. The first opening and the next one stay covered when practice starts.

{{evidence: d2-before-320, d2-rest-320, d2-group-9}}

{{evidence: d2-sequence-before-320, d2-sequence-rest-320, d2-group-310}}

{{evidence: d2-before-390, d2-rest-390}}

{{evidence: d2-sequence-before-390, d2-sequence-rest-390}}

{{evidence: d2-before-1440, d2-rest-1440}}

{{evidence: d2-sequence-before-1440, d2-sequence-rest-1440}}

The local Chromium review used synthetic data on base `96c1f82b`. The review captures include the local #277 changes. At 320, 390 and 1440 px, the word kept its position through selection and dismissal. The action and match controls measured at least 44 × 44 px. Strict Mushaf retains the smaller printed word boxes. The browser accessibility tree exposed each reference and the neutral missing-word cues. Spoken output still needs a screen reader check.

**Long answers and corrections.** Start with the essential distinction. For a seven-part comparison, show one difference at a time on a phone and make the full RTL table available. Keep a correction beside the affected explanation, retain earlier wording and connect each follow-up to its parent. Distinguish structured tables, diagrams and timelines from original images with descriptions. A quiz about two passages that share a phrase should ask about order, not simply which contains it.

The longer exploration also tried a contents list, previous and next sections, continuous reading with resume, zoomable attachments and a generated quiz. These are discovery examples. Check the ticket before adding a new control. Keep disputed aids out of practice until reviewed.

## D3 Direct recall

[#278](https://github.com/usmaanalii/personal-tools/issues/278) · [Setup, prompt and completion](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/recall.jpg) · [One at a time](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--one-at-a-time&viewMode=story)

**Direct recall.** From a marked aayah choose a prompt or Practise both. Skip the group picker on direct entry. A dedicated Recall session can still choose the group and method. Show progress and Reveal first. Offer Try again and Recalled after reveal. A failed save keeps the decision available for retry. On interruption, restore confirmed progress without an extra rating.

**One at a time.** Try both orders with a comparison and an explanation on 2:58. Cover both from the first frame, including accessible text. Distinguish the active target from muted blanks. Reveal one, switch and cover it again. Keep shared words and quotations protected while they could disclose a sibling answer. Resize the passage and change reading mode. Covers must follow the right words. Rate one prompt, then return to the original line with the other still pending.

### Rendered direct recall

Compare the middle and right panels with [One at a time](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--one-at-a-time&viewMode=story). The interactive story uses the verified QUL 1405H text on page 9. The first question covers words 10–15 of 2:58. The second covers word 6. The numbered buttons switch prompts without displaying the other question’s wording. **Practise both** offers the second question after the first saved result.

{{evidence: recall, d3-covered-390, d3-completed-390}}

The original story used the catalogue’s green palette. The new view carries the reader’s ivory page and near-black Arabic into the dialog. Sienna outlines distinguish active covers from muted ones. An apricot tint and underline mark the revealed words. **Read phrase** and **Study** follow the ratings so the covered view has one main action.

{{evidence: d3-before-390, d3-before-reveal-390, d3-revealed-390}}

At 320 px, progress shares a row with the question buttons. The prompt and Reveal fit together. The panel scrolls for longer answers. Desktop puts the controls beside the page to keep more lines in view.

{{evidence: d3-before-320, d3-covered-320, d3-completed-320}}

{{evidence: d3-before-reveal-320, d3-revealed-320}}

{{evidence: d3-before-1440, d3-covered-1440, d3-completed-1440}}

{{evidence: d3-before-reveal-1440, d3-revealed-1440}}

Chromium captures use the same synthetic questions on base `ab4b61aa` before and after the local #278 changes. Storybook simulates a review on 29 December 2026. The app uses the learner’s local date and includes reading settings. The new controls measured at least 44 × 44 px. Keyboard focus returned to the starting reference. Browser accessibility checks covered the neutral cues and revealed text. Listening with a screen reader remains open.

## D4 Search and comparison

[#279](https://github.com/usmaanalii/personal-tools/issues/279) · [All matches and Compare](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/search.jpg) · [Single match](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/reader.jpg)

From one match, open All matches. Lead with the Arabic excerpt and make the reference secondary. Underline the active occurrence even when the same word repeats. Search for قال within Al-Isrāʾ through An-Nās. Expand to the whole Qur’an and reverse the change without losing the query. Keep filters available on demand. Show Reset while filters are active.

Compare two labelled passages. Hide and reveal differences. Open the exact word in the Mushaf, then go back to the same result and scroll position. A partial list, no matches and a failed lookup need different messages. A retry keeps the phrase.

### From the preview to both occurrences

In the [Word Study story](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--word-study&viewMode=story), select **ٱلۡبَابَ** in 2:58 on QUL 1405H page 9. Choose **Find similar → All matches**. The preview stays beside the original line. The list takes the full height so each result has room for Arabic and a smaller reference. The old row linked to 12:25 once. The new list separates words 2 and 10 and skips the original aayah.

{{evidence: search, d4-results-390, d4-compare-390}}

The left and middle panels guide the hierarchy. The results use excerpts from the verified passage index. Compare checks the words against the reader’s edition and shows both complete aayaat, stacked on phones and side by side on desktop. The reader’s near-black text on ivory and sienna references carry through. An underline marks the exact word even when the apricot tint is hard to see.

{{evidence: d4-before-320, d4-preview-320, d4-all-320}}

{{evidence: d4-before-390, d4-preview-390, d4-all-390}}

{{evidence: d4-before-1440, d4-preview-1440, d4-all-1440}}

### Search, retry and return

Search for **قال**. **Filters** opens the range control. Limit the search to Al-Isrāʾ through An-Nās, load more, switch to the whole Qur’an and switch back. The count shows how much of each list is visible. **Reset** stays beside Filters so the reader can clear the phrase and range in one tap.

Select **17:62**. These examples delay the page request and then interrupt it once. **Retry** checks the same words in place. The empty example uses **ٱلۡبَابَ** in the limited range after the full index has loaded.

{{evidence: d4-empty-390, d4-loading-390, d4-recovery-390}}

{{evidence: d4-results-320, d4-recovery-320, d4-compare-320}}

{{evidence: d4-results-1440, d4-recovery-1440, d4-compare-1440}}

Choose **Compare**, show the differences, hide them and reveal them again. **Open in Mushaf** selects **قَالَ** on page 288. Back restores the list and focuses 17:62. Close returns to 2:58.

{{evidence: d4-hidden-390, d4-page-390}}

Local Chromium checks covered both reading layouts at 320, 390 and 1440 px. Search and comparison controls measured at least 44 px in both dimensions. Keyboard focus had a visible outline. The accessibility tree kept both references and replaced concealed words with “Hidden word”. Spoken output still needs a screen reader check. A short viewport test also checked the exact result and original word positions after opening word 10 of 12:25.

## D5 Page notes and Library

[#280](https://github.com/usmaanalii/personal-tools/issues/280) · [Study menu, results and saved question](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/library.jpg)

Page notes shows this page. Library searches all saved questions. Try a reference, a remembered word and an unlinked question. Use flat rows with a passage, reference and question. Keep filters and import accessible without expanding forms in the list. Distinguish an empty library, an empty search and a failed load.

Open a question. Keep its current answer prominent. Expand Study tools to compare, memorise or practise transitions. Group management actions separately. Preserve follow-ups, corrections and undo removal. Back restores the selected row, filters and scroll. Returning to the reader restores its passage. Changing accounts must never show someone else’s entries.

### From the page to the answer

The **Navigation and Library** board shows Study, Library and Question. In the app, Study keeps the shared menu over the reader, including its green navigation labels and sienna icons. Page notes opens over the lower part of the page on phones and beside the page on desktop. Questions at the same location share one excerpt from the displayed edition. The marked word distinguishes a word link from a whole aayah.

{{evidence: library, d5-after-390-study, d5-after-390-library, d5-after-390-question, d5-after-390-tools}}

Library keeps the ivory background, fine dividers and smaller sienna references. Its Arabic comes from the verified QUL passage index. A reference search shows that aayah even within a longer range. The plus button creates an unlinked question. Named paste and import buttons wrap onto two lines at 320 px. Search stays above the results while scrolling. Reset remains available when Filters is closed.

The current answer appears before Study tools, as agreed in the walkthrough. The menu and favourite remain available at the top. Questions with an original page keep a direct route back to it. At 320 px, scroll down through Study to reach Manage. The question used to sit below the results with study actions above its answer. There was no separate expanded state.

### Try the saved question

The [Saved Questions story](./iframe.html?id=quran-questions-recall--saved-questions&viewMode=story) starts with `opening`. Replace it with `1:1`, open the result and expand **Study tools**. Choose **Remove question** and **Undo removal**. Reset returns focus to search. Reload to reset the examples. Use the app for reader navigation, importing and follow-ups. The story omits the account menu and disables follow-up creation.

{{evidence: d5-story-tools-390}}

### Loading and recovery

The Library announces loading while it waits. A failed request offers **Retry questions**. If the retry returns an empty list, focus moves to **Saved questions** and the plus button is available. A search with no matches keeps the query visible and offers **Reset**.

{{evidence: d5-recovery-390-loading, d5-recovery-390-failure, d5-recovery-390-empty, d5-recovery-390-no-match}}

### Before and after

The paired Chromium captures use the same synthetic questions on page 1. The 390 px examples above show the new views alongside the reference. The baseline below shows the previous menu, Library and question, followed by both versions of Page notes.

{{evidence: d5-before-390-study, d5-before-390-library, d5-before-390-question}}

{{evidence: d5-before-390-notes, d5-after-390-notes}}

### At 320 px

{{evidence: d5-before-320-study, d5-after-320-study, d5-before-320-notes, d5-after-320-notes}}

{{evidence: d5-before-320-library, d5-after-320-library}}

{{evidence: d5-before-320-question, d5-after-320-question, d5-after-320-tools}}

### At 1440 px

{{evidence: d5-before-1440-study, d5-after-1440-study}}

{{evidence: d5-before-1440-notes, d5-after-1440-notes}}

{{evidence: d5-before-1440-library, d5-after-1440-library}}

{{evidence: d5-before-1440-question, d5-after-1440-question, d5-after-1440-tools}}

In the local build, keyboard return restored the focused row and position in both lists. Library also retained the query and Surah filter. A long unbroken question and twelve references fit at all three widths. The new row links and tool controls measured at least 44 px high. Chromium exposed the reference, question, answer, disclosure state and named action groups in its accessibility tree. The [preview tester](https://github.com/usmaanalii/personal-tools/issues/280#issuecomment-8262328051) confirmed VoiceOver output and that saved questions persisted after refresh.

## D6 Question editor

[#281](https://github.com/usmaanalii/personal-tools/issues/281) · [New question](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/search.jpg) · [Edit, add location and retry](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/editor.jpg)

Ask starts with the Arabic context, question, optional answer and Save. Leave source, image, topics and notes collapsed with their existing values intact. Library also supports an unlinked question. From 20:118, add 20:119, choose Word or Aayah and check both excerpts before saving. Cancelling selection keeps the first passage. Ask the learner to resolve ambiguous matches.

Open a section with an invalid field and focus the error. Retry a failed save without losing the draft or creating a duplicate. Reopen the saved question and check both locations, private image descriptions and earlier answers.

### Editing two passages

Open **Prototypes → Quran Questions & Recall → Question Editor** in [Storybook](./iframe.html?id=quran-questions-recall--question-editor&viewMode=story). The example starts on the first word of 20:118 in QUL 1405H. Add 20:119, link the aayah and save. The first save fails deliberately. Choose **Retry** and reopen **Edit question** to see both excerpts. Reloading the story resets the example.

{{evidence: editor, d6-story-edit-390, d6-story-picker-390, d6-story-retry-390}}

The editor uses the reader’s ivory background (#fdf7eb), burnt sienna actions (#893615) and Arabic typeface. Apricot underlining follows the verified selection. Long passages show up to nine words around the selection. The single column stays narrow on desktop. Save sits beside the heading, and secondary fields open below the answer. The display title lets the learner reword a saved question while keeping the original text.

The picker adds reference and phrase search to the board’s Word and Aayah choices. Numbered positions distinguish repeated words. **Choose on page** preserves direct selection for a draft started in Reader. **Add image** and **Add source** share a leading plus. The filename and limits stay visible when the image section is open.

{{evidence: d6-image-390, d6-edit-390}}

### From Ask to Retry

Compare the right panel in **Hybrid · New question** with the reader captures. Each row pairs the starting view at `f0a614ef` with local #281 changes on that base. The starting view uses the page picker. The new flow adds a synthetic source and described PNG before the simulated save failure.

{{evidence: search, d6-before-390, d6-after-390}}

{{evidence: d6-before-picker-390, d6-picker-390}}

{{evidence: d6-before-retry-390, d6-retry-390}}

{{evidence: d6-before-320, d6-after-320}}

{{evidence: d6-before-picker-320, d6-picker-320}}

{{evidence: d6-before-retry-320, d6-retry-320}}

{{evidence: d6-before-1440, d6-after-1440}}

{{evidence: d6-before-picker-1440, d6-picker-1440}}

{{evidence: d6-before-retry-1440, d6-retry-1440}}

Chromium checks covered both page directions, the 44 px targets, keyboard focus, picker cancellation, invalid URL recovery and a retry after a simulated lost response. The test account retained one question after retry. Reopening it showed both words, the link and the described image. The accessibility tree and automated checks covered labels and errors. Spoken screen reader output and live account sync still need a device check.

## D7 Qaf import

[#282](https://github.com/usmaanalii/personal-tools/issues/282) · [Choose, review and recover](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/import.jpg) · [#258](https://github.com/usmaanalii/personal-tools/issues/258) · [Comparison import](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--comparison-import&viewMode=story) · [Saved evidence](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--comparison-evidence&viewMode=story)

**Paste one answer.** Preview the matched passage directly. Retain editable input after invalid JSON. Check word positions against the edition before save. Preserve original wording separately when it differs from the printed text. Open the saved answer after reload.

**Import conversations.** Choose conversations by turn count. Review eligible turns with their parents, follow-ups and corrections. Expand sources and visuals on demand. Keep rejected turns out of the selection. Show saved, updated, skipped and failed counts separately. Retry only failed turns. Reimporting an attachment retains edits, notes and review history. Clearing the preview leaves saved questions intact.

The exploration paired four question types with a copyable Qaf request, structured response, validation and preview. Retain plain notes and legacy answers. The request builder was a proposal. Direct transfer from a private chat remains outside v2.

### Importing Qaf conversations

The [Qaf History story](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=quran-questions-recall--qaf-history&viewMode=story) starts with a synthetic file and **Passage comparisons** selected. Preview the three turns and tick all three. The story fails the follow-up once. Retry it, then open **View saved questions**. The example keeps its questions in memory until reload.

Compare the three panels with the rendered stages. The ivory surface (#fdf7eb), burnt sienna actions (#893615) and fine separators follow the board. The prototype keeps its own heading and body fonts, native file picker and labelled checkboxes. Each stage has one primary action. A single column leaves room for Arabic and long questions at 320 px and stays narrow on desktop.

{{evidence: import, d7-choose, d7-review, d7-results}}

The history file identifies an aayah. The review shows up to two lines from its page in the selected edition and labels the parent by turn number. Only a verified word match gets a word position. Compare the retry result with **Comparison Import**, which goes straight to the matched words in 2:58 and 7:161. The story isolates the preview. Library adds Save, Edit capture JSON and Cancel import.

{{evidence: d7-retry, d7-paste}}

### History review before and after

The earlier screen kept the picker and Library filters beside the turns. The new screen keeps the conversation selection behind **Back to conversations**. These full-page captures use the same three prompts, a synthetic account and QUL 1405H. The revision identifies the base for the local #282 changes.

{{evidence: d7-before-320, d7-after-320}}

{{evidence: d7-before-390, d7-after-390}}

{{evidence: d7-before-1280, d7-after-1280}}

## D8 Memorisation and transitions

[#283](https://github.com/usmaanalii/personal-tools/issues/283) · [Map, transition and reveal](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/map.jpg)

Scan the ordered themes and ranges. Hide themes without removing the ranges. Add a section for 19:65–66, then a transition from 19:65. Keep add controls out of the review path. A bad reference preserves the draft. Pending checks must not steal focus or allow duplicate saves.

Review the ending. Only Reveal next opening exposes the verified opening and rating choices. Back returns to the same entry. Check saved sections after reload. This journey concerns existing local maps. [#263](https://github.com/usmaanalii/personal-tools/issues/263) covers imported sequences.

{{evidence: map}}

### D8 in the Memorisation Map story

In **Prototypes → Quran Questions & Recall → Memorisation Map**, choose **Review 19:65–66** and then **Reveal next opening**. The local captures show the same synthetic map at 390 × 844 px. The recorded revision identifies the base used for the captures.

{{evidence: d8-map, d8-cue, d8-reveal}}

The ivory background, sienna markers and fine line follow the board. The map stays inside the saved question. Full references distinguish sections from different surahs, and **Add section** has a visible label. The saved row uses the reference so it can load without fetching Arabic. Opening it brings up a full ivory backdrop that keeps the question and its editing controls out of practice.

The example uses QUL 1405H page 310. Practice takes up to four words from the ending and three from the opening. The shared buttons give Reveal and Recalled a solid sienna background. The apricot underline appears only after reveal. Back and Escape return to the selected row.

## D9 Mistake history

[#284](https://github.com/usmaanalii/personal-tools/issues/284) · [Log, inspect and return](https://github.com/usmaanalii/personal-tools/blob/main/apps/prototype/quran-questions-recall/design-history/hybrid-study/evidence/mistakes.jpg)

**Refinement.** Use the field order in the first panel inside a compact contextual sheet. Keep the selected word visible. Show edition, page, reference, type and date. Expand a note only on request. Cancel leaves the count unchanged. Retry retains the entry.

Log the second occurrence of the same word on page 1 on two dates. Expand the word in history and open each date. Show the original edition and exact occurrence after a profile change. Return to the same group, date and focus. Resolve preserves history. Logging the mistake again reopens it. Leaving logging mode restores normal selection.

{{evidence: mistakes}}

### D9 in the Mistake History story

Open [Mistake History](?path=/story/quran-questions-recall--mistake-history). The story starts with two synthetic dates for ٱلرَّحِيمِ at 1:3:2. Choose **20 Dec 2026**, then **Mistake history** below the page. Focus returns to that date. Choose **+ Log** and select the same word to try the form.

The owner chose **By word** after reviewing this first implementation. The updated story puts totals behind **Daily counts**, uses the whole date row to open a word and keeps the mistake type in the return footer. The local **Mistake history options** record compares the approved boards with the updated reader.

### First implementation

{{evidence: d9-log, d9-history, d9-word}}

The sheet opens above or below the word on phones and to the right on desktop. **Save** stays in the header so it remains visible on short screens. The reader keeps its printed lines and marks the word in apricot with a sienna underline. These captures use the verified QUL 1405H page and full word reference in place of the board’s illustrative text.

The daily bars use the reader’s sienna alongside numeric counts. Each group names the mistake type, word, count and status. The date rows use the browser’s saved calendar dates. The return control sits below the reader navigation with the edition, page, reference and selected date.

## Page and range practice

**Implementation review · #264.** In Storybook, open **Quran Questions & Recall → Page Practice**. The ring around each linked aayah keeps the printed lines intact. Tap a ring or open **Page menu → Compare and recall** and tap the page count. Both routes open the same list. The list withholds protected opening words and prompts that quote an answer.

The D3 prompt keeps its apricot outline, bottom actions on phones and side panel on desktop. Page practice adds a scope choice before the first prompt and a single result at the end. **Try again** repeats the current prompt. Direct recall still saves a rating for that action. A blocked reveal offers an unrated skip.

Impeccable’s reading guidance informed the compact list. UI UX Pro Max’s touch guidance informed the spacing. At 320 px the first layout clipped **Practise page**. The prompts now scroll between the heading and the action. The list buttons have at least 44 px of height. Printed markers retain their smaller edition-specific dimensions. The page count provides a larger way to open the same list.

**Page practice · [#264](https://github.com/usmaanalii/personal-tools/issues/264).** Try page 9 with two questions on aayah 58 and one each on 59 and 60. Tap a marker or the page count. Group prompts by opening words and count. Practise one, both on 58 or the full page. Advance in Mushaf order, count each question once and leave future answers covered. Report completion in the footer and return to reading. An empty page offers no empty session.

**Range practice · [#265](https://github.com/usmaanalii/personal-tools/issues/265).** Preview pages 9–11 with eight questions. Update the count as the bounds change. A single page is valid. Distinguish invalid bounds, no eligible questions and unavailable pages. Cover current and later targets before the preview or the next page appears. Skip empty pages and duplicate links. Return from comparison to the same queue position. Pause covers the answer again. Resume, change range, repeat or finish without an extra rating.

The [Range Practice story](./iframe.html?id=quran-questions-recall--range-practice&viewMode=story) starts with eight synthetic questions on QUL 1405H pages 9–11. Changing the first page to 10 leaves five. The preview uses the walkthrough’s covered page and paired bounds. **Start range** sits beside the page number because a fixed bottom action obscured the last lines on a phone.

At 320, 390 and 1440 px, Chromium showed three covered openings on page 9, three on page 10 and two on page 11. Each target read “Missing word” at insertion and on the following frame. Revealing a word left the adjacent glyphs in place. Pausing after reveal removed the passage and kept the question number.

{{evidence: range-preview-320, range-paused-1440}}

## Flags and review

**Flagged recall and Review sample · [#266](https://github.com/usmaanalii/personal-tools/issues/266).** Flag before or after reveal. Undo without rating or advancing. Finish the sample with two of eight flagged, then jump from page 9 to 11, skipping 10. Recalled removes the item from the immediate retry queue. Keep flagged retains it for another pass. Offer a retry only when something remains.

### Flagged practice in an existing selection

The [Flagged Recall story](./iframe.html?id=quran-questions-recall--flagged-recall&viewMode=story) uses three synthetic questions on QUL 1405H pages 9, 10 and 11. The existing selection allows up to five questions. This smaller example keeps the walkthrough’s two flags and the jump over page 10. Page ranges belong to #265.

**Practise flagged** sits directly below the two counts. The review dates stay below the action so a learner can repeat the difficult words without scanning the schedule. A bookmark and the word **Flagged** confirm the choice. **Cover again** and **Pause** preserve it. Each retry opens with the target covered. **Recalled** and **Keep flagged** update saved flags without changing review dates.

{{evidence: flagged-summary-390, flagged-retry-1440}}

Chromium checks at 320, 390 and 1440 px covered keyboard toggling, reload, pause, the jump from 9 to 11 and the return to page 9. The summary fits the three-question example at 320 × 640 px. The desktop view keeps the dedicated session’s single reading column. Spoken screen reader output still needs a manual check.

**Saved flags · [#267](https://github.com/usmaanalii/personal-tools/issues/267).** Reopen at the last page with flags on pages 9, 11, 288 and 310. Practise pages 9–11, clear one flag, then review the entire Mushaf. Count questions once and distinguish those outside the range. Protect the review on entry. Read without rating. Keep flags local to the learner and browser, and explain when storage is unavailable.

The [Saved Flags story](./iframe.html?id=quran-questions-recall--saved-flags&viewMode=story) recreates those four pages with synthetic questions. Following the later Read ahead decision, normal reading stays uncovered. The review preview covers the first target and places **Read without rating** above the scope choice. Impeccable guided the single reading column. UI UX Pro Max informed the spacing between the two page fields.

Chromium showed both scopes without horizontal overflow at 320, 390 and 1440 px. In the keyboard walkthrough, page 11 initially showed three pages of progress because it counted page 10. The corrected view shows two of two, matching the preview. Keeping page 11 leaves one flag inside and two outside. Spoken output still needs a screen reader check.

**Spaced review · [#268](https://github.com/usmaanalii/personal-tools/issues/268).** Four flagged questions can mean only one due. Again tomorrow uses the local review date. Successful reviews suggest 3, 7, 14 and then 30 days. Show the date, other intervals and retirement. Clearing the immediate retry does not cancel the next review. The walkthrough’s time preview is a demonstration control.

**Catch up · [#268](https://github.com/usmaanalii/personal-tools/issues/268).** After five missed days, try six overdue, one due today and one future item. Offer the oldest three, all seven due or a page range. Break ties in Mushaf order. Continue or stop after a short round. Preserve future dates and outstanding items. Recheck on return and local date change. Show the next review when caught up.

## Recall during reading

**Reading · [#269](https://github.com/usmaanalii/personal-tools/issues/269).** Leave normal recitation uncovered by default. A cue and remaining count invite practice without opening it. Dismiss without changing dates. Rating updates only that question. Page turns do not require clearing earlier items.

**Read ahead.** From page 8, choose the next-page cue to enter page 9 already protected or turn normally to read. Within a page, mark the opening before the target. Optional covers protect overdue words. Uncovering one to read does not rate it. This later choice supersedes the early Saved flags demo that covered text on ordinary entry.

**One at a time.** With two overdue prompts on 2:58, repeat D3 in both directions. Confirm that the untouched question remains overdue after rating the other. Keep it covered on return and reload after protected recall until the reader explicitly uncovers it. Restore line and focus without launching another question.

## Earlier directions

The owner chose B for refinement, then chose Hybrid. A supplied the warm reading surface. B made a large result set easier to scan. C let the learner inspect a single passage without leaving the page. Hybrid keeps the page visible for a quick lookup and opens the full index only when requested.

{{evidence: paper, index, context}}

The earlier B designs explored the bottom row, dedicated search and Page notes. Their indigo palette and white background were superseded.

{{evidence: index-reader}}

{{evidence: index-search}}

{{evidence: index-notes}}

## Evidence and verification

The boards come from the _Redesign study library for Mushaf_ review on 27 December 2026. ImageGen produced the concepts from the mobile reading brief and the subsequent journey review. The recorded revision is the [repository baseline during the board review](https://github.com/usmaanalii/personal-tools/tree/2499cd9ae8ecc954978c97a849ebb520397ca049/apps/prototype/study-library). Capture details use the original file times and pixel dimensions. The later walkthroughs from 27–28 December used private examples. Their scenarios are described here so the files can stay local.

Use the [prototype guide](https://github.com/usmaanalii/personal-tools/tree/main/apps/prototype/quran-questions-recall) for existing journeys. Each ticket defines the required outcome. Reproduce the named states with synthetic data at 320 and 390 CSS pixels and on desktop. Compare the reading area, spacing, controls and return position with the approved panels. Check keyboard focus, 44 px controls, RTL navigation, touch and screen reader output before and after reveal. Pair each implemented capture with its reference, link the tested revision and record any remaining difference. Keep the original concepts intact.
