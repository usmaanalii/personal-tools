## Decision for review

**Start with compact lookup for short meanings in portrait.** It keeps the selected line in view. Use expanded details for long meanings, errors or layouts where a compact panel would cover the word. The bottom sheet remains an alternative. The owner’s choice is pending.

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

## Reader and page controls

**Current.** The default view keeps the printed layout clear, with a small cue to show page controls. The open panel covers upper lines, and Previous and Next wrap apart on the phone. There is no first-use cue that the words themselves can be selected. (F3, F4)

**Suggested.** Add a brief word-selection cue near the controls. Put Previous, page number and Next together. Keep progress near that group and put Browse, Search and Learned vocabulary in a separate row. Preserve the page bounds and its dismissible controls. This proposal is described here for review. The images show the current reader.

{{evidence: phone-reader-hidden, phone-reader-controls}}

{{evidence: landscape-reader-hidden, landscape-reader-controls}}

## Learning and library

**Current.** Word details offers learning, and page controls can show confirmed and unverified coverage. The library has separate guest and signed-in views. Expanded filters push results down the phone screen. A reference such as “1:2, page 1” leaves the destination implicit. (F5, F6)

**Suggested.** Keep the primary learning action visible with confirmation or Undo next to it. In the library, keep search, active filters and Reset near the results. Put grammar and root filters in a secondary group, and label the location link “Open original occurrence”. The images show the current library.

{{evidence: phone-library-guest, phone-library-populated}}

## Browse Surahs and Search Quran

**Current.** Browse shows chapter names and numbers but gives no example in the input. Search explains numeric references, with no equivalent hint for Arabic or English keywords. (F7, F8)

**Suggested.** Keep the two routes. In Browse, show examples such as “Al-Baqarah, البقرة, or 2”. In Search, provide examples for an Arabic keyword, an English keyword and a reference. Carry useful examples into empty results. Preserve RTL input and Arabic results, result attribution and the reading return position. The images show the current screens.

{{evidence: phone-surahs, phone-search}}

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

The owner approved publication for review on 21 December 2026. The lookup decision is pending. The public reports omit workstation paths and the temporary preview URL from their metadata. Physical-device safe areas, touch dismissal, screen-reader behaviour and live account data remain unverified.
