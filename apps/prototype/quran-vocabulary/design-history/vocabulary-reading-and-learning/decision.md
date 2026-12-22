## Accepted design

Usmaan published the five choices below in the Storybook decision history. The implementation and its verification are tracked in [#196](https://github.com/usmaanalii/personal-tools/issues/196).

- **Word details.** Use the bottom panel. The owner preferred its cleaner presentation and called out the open-keyboard case. [Published decision](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-vocabulary-reading-and-learning--docs&viewMode=docs#decision-9a9da6b9-f98d-4c65-b96e-e744f55b350b)
- **Reader controls.** Use the reader-first header and page footer. The owner cited its resemblance to existing solutions. [Published decision](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-vocabulary-reading-and-learning--docs&viewMode=docs#decision-f5ea3aa6-c88d-4567-9c4b-14fa3d369f8a)
- **Find in the mushaf.** Dismiss the keyboard on result selection and offer Back to results. [Published decision](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-vocabulary-reading-and-learning--docs&viewMode=docs#decision-879bdef2-4e76-4d7a-a332-ca36f704bf3a)
- **Chapter browsing.** Use the Arabic-first chapter index. [Published decision](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-vocabulary-reading-and-learning--docs&viewMode=docs#decision-9ac7a644-a068-4c8b-b072-3fe2a4b54669)
- **Learned Words.** Use Recent, By surah and By root, with Arabic roots on the right and word counts on the left. [Published decision](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-vocabulary-reading-and-learning--docs&viewMode=docs#decision-f5594b27-740f-4f67-88a8-675970628c2b)

Compact lookup, persistent navigation and keeping the current layouts remain available for comparison. The selected screenshots were captured at [914fab5](https://github.com/usmaanalii/personal-tools/commit/914fab55f67ec255be912fc55836017720a4cb0e). The decision links show publication dates and any rationale supplied by the owner.

## Shipped implementation and verification

The accepted design shipped in [172d52d](https://github.com/usmaanalii/personal-tools/commit/172d52d9a9f092b7550f009937145aae8d437f6b). The [release checkpoint](https://github.com/usmaanalii/personal-tools/issues/196#issuecomment-7929725318) records the hosted guest checks. The [implementation issue](https://github.com/usmaanalii/personal-tools/issues/196) tracks acceptance and the remaining evidence limits.

### Word details on page 19

Both pairs use the same Arabic word and gloss. The portrait panel keeps the lookup controls visible and covers the selected line in this example. At 844 × 390, the edge panel leaves the word visible and shows the learning action and word navigation together. Escape returned focus to the selected word in both Chromium viewports.

{{evidence: phone-word-details, final-phone-word-details}}

{{evidence: landscape-word-details, final-landscape-word-details}}

### Reader controls

Browse chapters, Search Quran and More sit in the header. Previous page, the page jump and Next page share the footer. The 390 × 844 view keeps the printed lines clear with controls open. Landscape retains vertical scrolling.

{{evidence: phone-reader-hidden, final-phone-reader-hidden}}

{{evidence: phone-reader-controls, final-phone-reader-controls}}

{{evidence: landscape-reader-hidden, final-landscape-reader-hidden}}

{{evidence: landscape-reader-controls, final-landscape-reader-controls}}

### Find and chapters

Find opens inside the reader. Selecting a result marks the exact aayah, and **Back to results** restores the query and list position in the browser checks. The direct Search route remains available. The chapter index leads with Arabic and keeps chapter numbers in a consistent column.

{{evidence: phone-search, final-phone-search, final-phone-find}}

{{evidence: phone-surahs, final-phone-surahs}}

### Learned Words

Guest access still offers sign-in and a return to reading. Recent, By surah and By root are visible above the saved list. In By root, Arabic headings sit on the right and counts on the left. The populated and grouped captures use sample words.

{{evidence: phone-library-guest, final-phone-library-guest}}

{{evidence: phone-library-populated, final-phone-library-populated, final-phone-library-roots}}

### Reassessment evidence

The baseline and final local captures use the same phone dimensions, page, word, and matching chapter, search and learned-word fixtures where applicable. The grouped-root capture uses the hosted Storybook fixture. The short visual viewport and CSS safe-area tests emulate browser conditions. The owner confirmed the requested zoom and physical-device checks. Device models, browser versions, and screen-reader observations were not supplied for this record. Those checks are owner-reported.

## Exploration before approval

**Explore the bottom sheet as the default word lookup.** The owner prefers the sheet and asked to resolve how it works with in-reader search. The earlier experiments below explain where the sheet can cover a selected word. The interactive concepts use the first two QUL pages and sample data. They are ready for design review.

- Compare the reader controls. [A · Reader first](https://usmaanalii.github.io/personal-tools/storybook/?path=/story/quran-vocabulary-reader-design--reader-first) · [B · Persistent navigation](https://usmaanalii.github.io/personal-tools/storybook/?path=/story/quran-vocabulary-reader-design--persistent-navigation)
- Check lookup and search. [Word panel](https://usmaanalii.github.io/personal-tools/storybook/?path=/story/quran-vocabulary-reader-design--word-panel) · [Find with simulated keyboard](https://usmaanalii.github.io/personal-tools/storybook/?path=/story/quran-vocabulary-reader-design--find-with-keyboard)
- Explore Arabic-first navigation. [Chapter index](https://usmaanalii.github.io/personal-tools/storybook/?path=/story/quran-vocabulary-reader-design--chapter-index) · [Grouped learned words](https://usmaanalii.github.io/personal-tools/storybook/?path=/story/quran-vocabulary-reader-design--arabic-first-library)

In the keyboard story, choose the result, then use **Back to results** to return to the query. In the library, switch between Recent, By surah and By root. The fixture records learning changes only while the story is open. The keyboard preview reserves part of the viewport on screen. It needs separate verification with physical phone keyboards.

## Word details

**Current.** Selecting a word opens a full-screen dialog. The Arabic word, English meaning and attribution are easy to scan, but the selected line disappears. The learning action is partly clipped in short landscape. (F1, F2)

### Same word in portrait

The three captures show the same word, English gloss and **Sign in to learn** action. The sheet covers the selected line in this example. The compact panel leaves it visible.

{{evidence: phone-word-details, sheet-390, lookup-390}}

### Same word in landscape

The sheet becomes an edge panel and leaves the selected word visible. The compact panel overlaps the word in the tested placement. The full-screen layout leaves the learning action partly below the scroll boundary.

{{evidence: landscape-word-details, sheet-844, lookup-844}}

**Trade-off.** The sheet keeps controls in a stable location and accommodated the long fixture with internal scrolling. The compact panel overflowed with long text at 320 × 568. It needs a placement rule and a fallback. The full-screen layout is a candidate for that fallback once the learning action stays reachable.

The alternatives are rendered experiments made with temporary styles on the existing dialog. They share its modal behaviour. Escape restored focus in six emulated checks. Movement across words, expanded-mode switching, safe areas and screen-reader behaviour need separate verification. Axe found no confirmed violations in those checks and left contrast and hidden-focus items for manual review.

**Proposed lookup.** Start with the selected Arabic word, its short meaning, its source, and the learning action. Keep Close and previous/next word reachable. Expand in place for grammar, dictionary, long meanings and partial or failed sources. Leave the selected word visible where possible. If the sheet covers the selection, scroll the page as a whole just enough to reveal it where space permits. In short landscape use a side panel if both columns fit, or a dedicated details view with the word and reference pinned. Closing returns to the current word, including after paging. A labelled control expands the sheet, so dragging is optional.

### When search opens the keyboard

A keyboard can shrink the visible viewport while a fixed bottom panel stays positioned against the larger layout viewport. Lifting the whole sheet above the keyboard would also take space from the results on a short phone. Reserve the bottom sheet for lookup and give Search its own surface inside the reader. Keep the Mushaf mounted at the same location underneath. Use a top-aligned search field and a scrolling results area that fits the visible viewport. Use a side panel on wide screens when the printed page stays readable. [Chrome viewport behaviour](https://developer.chrome.com/blog/viewport-resize-behavior) · [MDN VisualViewport](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport)

- **Open Find.** Replace any word sheet with Find and remember the originating page, word and trigger. A secondary **Search Quran** action in word details offers this transition without requiring interaction with the page behind the sheet.
- **Type or edit.** Keep the input, Clear and Close reachable while the keyboard is open. Scroll results within the visible space. Dismissing the keyboard leaves Find and its query open.
- **Choose a result.** Release input focus, close Find and highlight the matching aayah in the Mushaf. Move focus to the revealed destination where appropriate. Open a word sheet when the reader explicitly selects a word.
- **Cancel or go back.** Cancel restores the original reader position and the invoking control or word sheet. After a jump, Back restores the query and result position without automatically raising the keyboard.

Use the browser's visible viewport geometry where necessary to size Find, including after rotation. Test on iPhone Safari and Android Chrome with Arabic and English keyboards, including short landscape. Check keyboard dismissal, zoom and focus return separately. The existing rendered sheet captures did not exercise an on-screen keyboard. [WAI modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)

## Reader and page controls

**Current.** The default view keeps the printed layout clear, with a small cue to show page controls. The open panel covers upper lines, and Previous and Next wrap apart on the phone. There is no first-use cue that the words themselves can be selected. (F3, F4)

**Proposed redesign.** Replace the controls panel with a small header and an independent page footer. The header has three entries. The current surah opens Find on Browse, **Search** opens Find on Search, and **More** opens a short menu for preferences, learned words and account. Put **Previous · Page number · Next** in a single footer row outside the print. The page number opens a page jump. In focused reading, collapse the chrome to a small, labelled way back to the controls. Keep gutters and page placement stable when changing chrome states, and use the available margin before reducing the Mushaf's readable size.

Put **Highlight known words** and coverage behind **Learning** in the More menu. Link to **Learned words** from the learning confirmation as well. The header links a place to navigation, a pattern documented in Tarteel. [Tarteel reader navigation](https://support.tarteel.ai/en/articles/12414480-ai-voice-search) · [Tarteel layout settings](https://support.tarteel.ai/en/articles/12414375-layout-options)

**Alternative.** A permanent **Read · Find · Words** navigation bar makes the library one tap away and suits readers who move frequently between study tasks. It takes vertical space on every phone view and competes for the same lower edge as word lookup. Compare first-use discoverability and room for the Mushaf against the proposed header and page footer before making navigation permanent.

{{evidence: phone-reader-hidden, phone-reader-controls}}

{{evidence: landscape-reader-hidden, landscape-reader-controls}}

## Learning and library

**Current.** Word details offers learning, and page controls can show confirmed and unverified coverage. The library has separate guest and signed-in views. Expanded filters push results down the phone screen. A reference such as “1:2, page 1” leaves the destination implicit. (F5, F6)

**Proposed redesign.** Present **Learned words** as an Arabic-first index. Put search and a visible **Recent · By surah · By root** selector above the first results. **Recent** is the default flat list. The two grouping views use a section heading and word count. Leave more space between groups than between the heading and its first row. Shared spacing tokens give a starting point of 24 px between sections and 8 px below the heading. Use thin separators inside a group and plain surfaces behind the groups. Reserve **Filters** for narrowing the entries, including grammar and origin. Show active filters and keep **Reset** alongside them. Keep missing root annotations distinct from genuinely unclassified words when the data distinguishes them.

In a mixed-language row, place the Arabic headword at the right of its own line. Give the English gloss its own left-aligned line and keep the original occurrence on a quieter line below. Put **Remove** in a labelled row action and keep Undo beside its confirmation. Long glosses wrap. **Open original occurrence** takes the reader to the selected word. Back returns to the same filter, group and list position. In the signed-out view, explain what signing in saves and keep a direct way back to reading. Distinguish first-use empty, no matching words, and missing annotation or request failure.

An alternative is a directory of surah and root groups that opens each group on its own screen. That helps with very large libraries but adds a step to every lookup. Start with visible groups and test a dense list before adding a separate directory. Root grouping has a domain precedent in Quran study tools. The proposed sections describe the existing library's word identities and annotations. [Open Islam word and root exploration](https://openislam.org/)

{{evidence: phone-library-guest, phone-library-populated}}

## Browse Surahs and Search Quran

**Current.** Browse shows chapter names and numbers but gives no example in the input. Search explains numeric references, with no equivalent hint for Arabic or English keywords. (F7, F8)

**Proposed redesign.** Use two clear views in Find. **Browse** shows the surah index when opened from the location label. Put the Arabic name first in the visual hierarchy, the translated or transliterated name beneath it, and the chapter number in a consistent position. Keep a separate **Page** jump for a known page. **Search** opens from the search control and shows examples for Arabic, English and references such as `2:255`. Results lead with the Arabic aayah, followed by the translation and its attribution. Selecting a chapter opens its first aayah. Selecting a result opens its exact aayah. Preserve the existing direct links to Browse and Search. Distinguish invalid references, zero matches, partial results and a failed request with a retry at the point of failure. [Quran.com bilingual search results](https://quran.com/sw/product-updates/arabic-and-translation-side-by-side-in-search-results)

{{evidence: phone-surahs, phone-search}}

## Arabic and RTL across the flow

In the English interface, keep navigation labels in the interface's language and put Arabic content in its own `lang="ar" dir="rtl"` blocks. Give English translations their own direction. Let mixed-language inputs use `dir="auto"`, use directional isolation for injected labels and references, and keep a locator such as `2:255` in a predictable order. Use logical spacing and alignment. In a fully Arabic interface, mirror the shell and directional navigation. Check that the controls still move to the preceding or following word and page in canonical order. Quran glyph placement, line breaks and diacritics follow the source Mushaf. Test long Arabic names, mixed punctuation and numerals, and long English translations at a narrow width. [W3C structural RTL](https://www.w3.org/International/questions/qa-html-dir.en) · [W3C inline bidirectional text](https://www.w3.org/International/articles/inline-bidi-markup/index.en)

## Research and prototype checks

This follow-up uses the pinned Impeccable 4.13.16 Shape workflow for the Read and Operate journeys. The earlier critique and audit describe the current UI. Tarteel's published documentation shows how it separates reader navigation and layout settings. Quran.com's Study Mode shows a way to move from reading to deeper study and back to the same place. These are product precedents. A 2019 evaluation of E-Hafazan with 30 participants aged 40–74 reported some difficulty with page navigation instructions and seeing links. It supports testing explicit navigation labels with readers in this context. The study did not compare these layouts. Tarteel's native keyboard interaction was not tested directly. [Impeccable source pin](https://github.com/pbakaus/impeccable/tree/46fe6de8d5e75961bf8c950f2b6126ca9044c7a6) · [Quran.com Study Mode](https://quran.com/en/product-updates/new-study-mode-on-quran-com) · [E-Hafazan evaluation](https://ir.uitm.edu.my/id/eprint/59763/)

Compare the same passage in the two control directions at phone portrait, short landscape and desktop. The rendered concepts cover word lookup, cancelling or completing Find, the chapter index, and a library populated with several roots and surahs. Readability and the ability to return to the right reading location are the decision criteria. A production follow-up still needs to verify guest sign-in return, library position restoration, complete word data, system keyboards and assistive technology.

## What a later implementation must preserve

Keep canonical glyphs and target geometry, the current reading location, direct links, Back and Forward, previous and next word across pages, attribution, and recovery from missing or failed data. Keep the learning action reachable, Escape working and focus returning to the appropriate word. Verify the account return path.

The [word-target record](https://usmaanalii.github.io/personal-tools/storybook/?path=/docs/design-history-vocabulary-word-targets--docs) covers hit areas and Browse words. Branding, backend changes and the separate Quran reader are outside this decision.

## Capture conditions

The source was [787628c](https://github.com/usmaanalii/personal-tools/commit/787628c268c8bae98d78e9539a9b0bd885cae020), confirmed as GitHub main on 21 December 2026. The captures use local Chromium 159.0.8154.6, CSS viewports of 390 × 844 and 844 × 390, local QUL page and font assets, reduced motion and external requests blocked. Browse and search used deterministic HTTP responses. The populated library ran through the actual route with a synthetic session and three fixture entries. Both lookup alternatives use page 19, word 2:125:20, the same QUL English gloss, and the same guest action, Sign in to learn.

The phone reader's page bounds were identical before and after opening controls. The open panel covers the upper lines. The full-screen dialog hides the Mushaf and partly clips the learning action in short landscape. The search input computed RTL for Arabic. Opening Al-Baqarah from Browse loaded page 2 at its starting occurrence. Opening the fixture search result marked 1:1 on page 1, and browser Back restored the result. Escape returned focus to the selected word in both baseline sizes.

## Journey and state inventory

| Surface                   | Entry, transitions and exits                                                                                                                                                                                                                                                                                                                                                      | Existing evidence and limits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Read and resume           | Open the reader or a direct page link. Load the QUL page and font, resume the saved page without a query, or retry a failed load. Tap the background or activate the hint for controls. Close controls to return focus. Use previous and next or the swipe at page boundaries.                                                                                                    | [Page navigation](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/vocabulary-page-navigation.test.tsx) and [controls](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/vocabulary-reading-controls.test.tsx). Captured hidden and shown. Landscape scrolls a larger page.                                                                                                                                                                         |
| Look up and return        | Select a word or open a direct word link. Wait for the word and gloss. Meaning may be long, missing or retriable. Previous or Next traverses pages. Close, Escape or Back returns to reading. Focus follows the destination word across a page boundary. Forward can reopen the selection.                                                                                        | [Details stories](https://usmaanalii.github.io/personal-tools/storybook/?path=/story/prototypes-quran-vocabulary-word-details--long-meaning), [word navigation](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/vocabulary-word-navigation.test.tsx), [direct links and history](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/vocabulary-word-links.test.tsx). Captured the short meaning and checked Escape. Cross-page tests ran in Vitest. |
| Learn and see progress    | Guest sees Sign in to learn with a return link. Signed-in reader can mark a translated word known and sees confirmation when saving completes. Remove and Undo retain the lookup. Failed lookup or save exposes recovery. Open controls to see page-specific confirmed and unverified coverage.                                                                                   | [Learning states and recovery](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/vocabulary-learning.test.tsx) and [coverage](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/vocabulary-page-coverage.test.tsx). No live sign-in or sync in this review.                                                                                                                                                                                          |
| Review learned vocabulary | Open Learned vocabulary from controls or the direct address. Sign in or return to the same library filters. Search, sort and group by Surah or root. Distinguish empty library, no matches, loading and unavailable grammar, and partial annotations. Retry failed retrieval. Confirm removal and Undo, or open the original occurrence and return to the saved reading location. | [Library states, history and actions](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/library/library.test.tsx) and [root groups story](https://usmaanalii.github.io/personal-tools/storybook/?path=/story/prototypes-quran-vocabulary-learned-vocabulary--root-groups). Captured guest and populated routes. Grammar, removal and Undo were exercised by existing Vitest cases.                                                                                                           |
| Browse Surahs             | Open Browse chapters, filter by number, Arabic or transliteration, select a canonical start, or go back to reading. The list can load, fail with Retry or report zero matches.                                                                                                                                                                                                    | [Browse integration cases](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/surahs/surahs.test.tsx). Captured three fixture rows and checked the destination route.                                                                                                                                                                                                                                                                                                                         |
| Search Quran              | Use the reader controls or direct address. Enter Arabic, English or a reference. The query survives refresh and Back/Forward. Follow a result to its marked location. Invalid references, loading, no results, partial results and failures require different feedback.                                                                                                           | [Search journey](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/search/search.test.tsx), [history](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/search/search-history.test.tsx) and [search result states](https://usmaanalii.github.io/personal-tools/storybook/?path=/story/prototypes-quran-vocabulary-search-results--empty). Captured the fixture result and checked keyboard activation, the destination and Back.                     |
| Account and return        | Open Sign in from controls, word details or a restricted library. Cancel to return or sign in and resume. Profile can return to the previous reader position.                                                                                                                                                                                                                     | [Fixture browser sign-in contract](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/tests/prototypes/quran/reader-auth.e2e.ts) and [learning return-link test](https://github.com/usmaanalii/personal-tools/blob/787628c/apps/prototype/quran-vocabulary/vocabulary-learning.test.tsx). Live completion is tracked in [#191](https://github.com/usmaanalii/personal-tools/issues/191).                                                                                                                       |

## Assessment methods and limits

Impeccable 4.13.16 at the [reviewed pin](https://github.com/pbakaus/impeccable/tree/46fe6de8d5e75961bf8c950f2b6126ca9044c7a6), engine 0.1.51, ran the authorised critique and technical audit. The reports below record scope and scores. The scoped detector saw zero matching patterns in source and ten browser overlay checks. Axe reported zero confirmed violations in ten captures and incomplete contrast and hidden-focus rules. Page 19 showed 32 of 146 portrait word bounds below 24 CSS px in at least one dimension. Spacing, exceptions and assistive technology remain separate checks.

[UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/425e9b04ff3f37abb03b75401cb1861e521681fa) search queries covered mobile target sizes, modal focus, navigation and bidirectional search. Keep visible focus and test overlays for obscured focus. Apply target guidance to surrounding controls without moving printed words. Keep labels in the shell direction and use contextual RTL for Arabic results and queries. The browser check confirmed Arabic input direction. The search results did not establish a need for autocomplete or a palette change. The [accessibility skill](https://github.com/addyosmani/web-quality-skills/tree/c6b06ad1285cd6b129b58455b2eec96ab6b67fa7/skills/accessibility) guided the distinction between automated checks and observed interaction.

The owner approved publication for review on 21 December 2026. Use **Design decisions** to publish a choice for each screen and link it from the implementation ticket. The public reports omit workstation paths and the temporary preview URL from their metadata. Physical-device safe areas, touch dismissal, screen-reader behaviour and live account data remain unverified.
