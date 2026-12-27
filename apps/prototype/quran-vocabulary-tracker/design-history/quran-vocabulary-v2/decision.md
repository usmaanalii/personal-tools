# Quran Vocabulary v2 design audit and proposal

23 December 2026 · Implemented · Device verification pending

[See the reading-first designs](#mushaf-reading-first) · [Browse the screen and UI state demonstrations](#screen-and-ui-state-demonstrations).

## Accepted scope

The owner approved the focused Mushaf, an annotation region outside the print and an Aayah view with larger word targets. Find and Vocabulary remain part of the reader. Recall needs a separate specification for queue eligibility, self-rating and interrupted sessions. Implementation and release checks are tracked in [#205](https://github.com/usmaanalii/personal-tools/issues/205).

- [Reader and annotation design](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-quran-vocabulary-v2--docs&viewMode=docs#decision-e1b95097-82f7-4d4e-bcc9-5ed72bb07a59)
- [Reading and word lookup](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-quran-vocabulary-v2--docs&viewMode=docs#decision-d8b3af8c-4da1-485c-8a10-c8c52bb5b6f0)
- [Accessible reading view](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-quran-vocabulary-v2--docs&viewMode=docs#decision-e205835e-4f7c-4b10-9d0f-e43d0b95c0e3)
- [Vocabulary and recall](https://usmaanalii.github.io/personal-tools/storybook/iframe.html?id=design-history-quran-vocabulary-v2--docs&viewMode=docs#decision-80782f5d-9b33-4774-90f1-862f69eb1051)

## Implementation verification

GitHub Pages published the [reader implementation](https://github.com/usmaanalii/personal-tools/commit/c951aa86a70758b9467a7374c8ac708db51b3fc5) in [release 8fe19c8](https://github.com/usmaanalii/personal-tools/commit/8fe19c872846a64ccf8fe2bad7ce8310b623b7c0). The [release workflow](https://github.com/usmaanalii/personal-tools/actions/runs/51451706462) passed the browser journeys, Storybook catalogue checks, deployment and hosted checks.

The [release checkpoint](https://github.com/usmaanalii/personal-tools/issues/205#issuecomment-8011051965) records the owner's decision to publish while [translation permission #204](https://github.com/usmaanalii/personal-tools/issues/204) remains open. [#205](https://github.com/usmaanalii/personal-tools/issues/205) still needs checks on physical phones in Safari and Chrome, including short landscape, keyboard dismissal and return, and screen-reader focus at larger text sizes.

### Local checks before release

The local build starts from `c890e6e`. The baseline on page 19 covered the final word of 2:126 at 320 × 640 and 390 × 844. With the annotation in its own pane, the word and sample gloss stay visible at those sizes and at 844 × 390 and 1440 × 900. Escape restores the previous scroll position and focus. The viewport checks use the real route, local QUL assets and a sample gloss.

Local and Linux Chromium preserved relative word positions when resizing the opening and dense pages. Chromium and WebKit mobile emulations exercised Aayah navigation and inspected the accessibility tree at larger text size. The browser journeys also covered touch scrolling, the landscape safe-area overrides, Find dismissal and return to a result. Physical-device and screen-reader checks remain open.

The route uses the report’s full-screen study destinations on phones. Find supports Surah browsing, Arabic and English search, an exact aayah preview and page jump. Reading settings holds the reading layout, known-word highlight and coverage controls. Vocabulary shares the study navigation and preserves the library’s filters on return from an original occurrence. Contextual sign-in, email confirmation and expired-session recovery retain the selected word.

The local verification ran 565 Prototype tests, 111 Storybook catalogue checks and 34 Pages browser checks. The Pages suite skipped three checks for features outside this build. The focused reader passed eight checks in both iPhone WebKit emulation and Linux Chromium. The Linux test also compared normalised word positions on opening and dense pages. The mobile captures used sample meanings and browser emulation. Automated accessibility checks covered lookup, Find, Reading settings and Vocabulary.

### Reader stories

- [Mushaf](./?path=/story/prototypes-quran-vocabulary-tracker-focused-reader--reading)
- [Aayah view](./?path=/story/prototypes-quran-vocabulary-tracker-focused-reader--aayah-words)
- [Reading settings](./?path=/story/prototypes-quran-vocabulary-tracker-focused-reader--reading-settings)
- [Find and aayah preview](./?path=/story/prototypes-quran-vocabulary-tracker-find--reference-preview)
- [Invalid page](./?path=/story/prototypes-quran-vocabulary-tracker-find--invalid-page)
- [Partial results](./?path=/story/prototypes-quran-vocabulary-tracker-search-results--partial-coverage)
- [Return to a result](./?path=/story/prototypes-quran-vocabulary-tracker-search-results--return-to-result)
- [Word details](./?path=/story/prototypes-quran-vocabulary-tracker-word-details--retry-save)
- [Email confirmation](./?path=/story/prototypes-quran-vocabulary-tracker-sign-in--check-email)
- [Learned vocabulary](./?path=/story/prototypes-quran-vocabulary-tracker-learned-vocabulary--remove-and-undo)

## Mushaf reading first

Give the canonical Mushaf the largest usable reading area by default. The resting screen has one compact strip outside the print for **Previous**, **Page**, **Next** and **Show controls**. Use the available width by trimming excess margins before reducing the page. Keep the approved glyphs, line breaks and relative word positions. On short screens, let the page scroll at a readable size. The first-use word hint sits outside the print and can be dismissed.

{{evidence: mushaf-phone-read, mushaf-small-read, mushaf-phone-first}}

{{evidence: mushaf-landscape-read, mushaf-wide-read}}

**Show controls** reveals Read, Find, Vocabulary, reading settings and Aayah view. A word meaning appears only after selection. Both use a separate region below the print on phones or beside it when there is enough width. Keep the selected line clear, even if the page has to scroll within its region. Closing a panel restores the reading height, scroll position and focus. Help, notices and progress stay outside the Arabic.

{{evidence: mushaf-phone-controls, mushaf-phone-lookup, mushaf-landscape-lookup}}

In the 390 × 844 concept, the resting Mushaf region is 794 CSS px tall. The controls strip takes about 50 CSS px before device safe-area insets. The local Chrome sample kept the final word of 2:126 visible and selectable with lookup open at 320 × 640, 390 × 844, 844 × 390 and 1440 × 900. Escape returned focus and restored the previous scroll position. The reading area regained its original size after closing the controls. Production still needs the approved QUL layout, device safe areas and the same checks across full pages.

## Current design

The focused Mushaf above defines how the app rests while reading. The examples below specify the contents of the study tools and their annotated states. Aayah view gives the selected passage a stable reference and larger word controls.

{{evidence: interaction-wide-lookup}}

{{evidence: interaction-lookup-guest, interaction-landscape-lookup, interaction-large-targets}}

Save and validation errors use a muted ochre surface with a visible alert icon, concise consequence and an explicit next step. The **Try again** action uses the same evergreen as the rest of the interface. The failed save keeps the Arabic, gloss and prior unmarked state in view. An invalid reference keeps what the reader typed and gives a valid range.

{{evidence: interaction-save-failure, interaction-find-empty, interaction-known-undo}}

### Design system for the next round

Use reading paper `#fcfdf9`, ink `#152821`, navigation `#142a22`, annotation `#edf3ea` and selected word `#d9ed9e`. Use `#494222` on `#f1edda` for recoverable errors, with the alert icon and copy carrying the message. That text pair measures 8.57:1. Keep **Read**, **Find** and **Vocabulary** named and easy to reach through **Show controls** from the Mushaf. Group the library with spacing and rules. Use an in-place status for save, retry and undo.

Geist provides the interface type. Noto Naskh Arabic is used in the review frames to show Arabic hierarchy and line membership. Production Mushaf requires the approved QUL glyphs, font pairing and canonical line geometry. [Geist licence](https://github.com/google/fonts/tree/main/ofl/geist) · [Noto Naskh Arabic licence](https://github.com/google/fonts/tree/main/ofl/notonaskharabic)

## Why the scores were low

The original **25/40** was the Impeccable usability critique of the deployed guest experience. Recognition scored **1/4**, while consistency, efficiency and help each scored **2/4**. A guest had to guess that words could be tapped, reveal controls to find Vocabulary, and work through dense word targets. The **13/20** was a separate technical audit. Accessibility and responsive design scored **2/4** each because controls covered words at some sizes and some touch targets crowded each other. Quran.com, Tarteel and Quranic supplied patterns for reference. The scores came from the project's own audits.

An independent walkthrough of the **controlled v2 prototype** rated the sample **29/40**, in Impeccable's Good band. The scores for heuristics 1 through 10 were **3, 3, 3, 3, 2, 3, 3, 3, 4, 2**. Recovery scored best after the prototype kept the failed action in context and restored focus after browser Back. Dense print targeting, help discoverability and incomplete account lifecycles limit the sample. The latest task checks below also cover Arabic normalization and Undo. Keep the prototype score in its own series. A comparable production rescore needs the same routes, fixtures and viewports as the baseline.

### What the revised interaction demonstrates

| Task                                  | Deployed guest baseline                                                                                  | Verified design prototype                                                                                                                                                                                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Discover word lookup and Vocabulary   | No word-tap cue. Vocabulary was behind Show page controls and More.                                      | A first-use cue is next to the passage. Vocabulary opens directly from persistent navigation in the scored fixture.                                                                                                                                   |
| Keep the tapped word in view          | The word panel covered the final word of 2:126 in the 390 × 844 dense-page sample.                       | That occurrence remained inside the reading region and clear of the annotation at 320 × 640, 390 × 844, 844 × 390 and 1440 × 900.                                                                                                                     |
| Navigate page 19 by keyboard          | 146 word buttons in sequential Tab order.                                                                | The same 146 occurrences use one Tab stop. Arrow keys move between words. Escape returns focus to the word.                                                                                                                                           |
| Select words with a larger target     | At 320 × 640, 44 undersized word targets lacked 24 CSS px clearance in the sampled Mushaf.               | Aayah view retained 2:126 and provided 30 rows, each at least 49 CSS px high at the four tested viewports. Compact print targets still need the alternative.                                                                                          |
| Recover from a search or save problem | The guest audit sampled reference search success. Signed-in failure and retries were outside that scope. | Invalid 1:99 retained input and offered a valid range. Arabic with diacritics found its sample result. Back restored the query and result focus. A simulated save failure kept the selected word visible, and retry and Undo updated its known state. |

Playwright and Chrome ran the checks against a local two-page fixture. The signed-in and network states are simulated. Axe returned zero tagged violations in the sampled lookup view at 390 and 1440 CSS px, and on the static design sheet at those widths. A root-text scaling check supports horizontal reflow at 390 CSS px. The production check still needs assistive technology, browser zoom, device input, full-Quran search, authentication, real failures and network performance.

### What earns a higher score in implementation

1. Repeat the five tasks above on the same guest routes and viewport sizes as the original audit. Add a signed-in fixture for slow, failed and conflicting saves.
2. Keep the compact navigation strip, on-demand controls, same-line lookup and the larger-target alternative usable at 320 CSS px and in short landscape. Verify keyboard order, focus return, announcements and touch selection on mobile Safari, Chromium and assistive technology.
3. Keep one source of truth for colour, type and state styling. Verify contrast, font loading and constrained-network behavior against the production build rather than inferring them from the visual design.
4. Re-run Impeccable Critique and Audit after implementation. Use **32/40** for usability and **16/20** for technical quality as provisional review goals. Require evidence for each high-priority finding as well as the totals.

## Decision

Open in the focused Mushaf. Keep page navigation available in the compact strip and reveal **Read**, **Find** and **Vocabulary** through **Show controls**. Preserve the selected Arabic line while showing its contextual meaning in a separate region. A reader can inspect meanings without signing in. Offer an aayah-by-aayah word view with larger controls for readers who need easier targeting, text scaling or linear navigation.

This proposal covers the current product functions. A short, self-directed review session is drawn as a separate extension for owner consideration. “Known” means a reader has marked a verified word identity as known. It makes no claim about mastery, the percentage of a Surah understood, or Quran memorisation.

## Method and scope

- Read the prototype's PRODUCT.md, functional documentation and design process. Used documented behaviour and QUL content constraints as design inputs. Existing UI, components and decisions were used to audit the baseline and compare prior findings after the independent reviews.
- Used Impeccable 4.13.16 and engine 0.1.51. Ran its direction seed in Operate mode, with the Mushaf canvas borrowing the Read mode's restraint. The project records the skill at [pin 46fe6de8](https://github.com/pbakaus/impeccable/tree/46fe6de8d5e75961bf8c950f2b6126ca9044c7a6).
- Separated heuristic critique from mechanical and browser checks. Two independent reviewers inspected the served QA preview. The locally reviewed source revision was `ab6b9d47a0c65b806218a7b348402791f0b30c6a`. The vocabulary directory is identical at public revision `edd4f5d`. GitHub Pages returned Last-Modified 23 December 2026 00:32:14 UTC. The exact deployed commit was not established.
- Walked the guest experience in Chrome with desktop and phone emulation. Reviewed the signed-in flows from the functional spec. No authenticated, physical-device or screen-reader session formed part of the baseline. The review describes expert walkthroughs, not user testing.
- Used Impeccable Shape for scope and alternatives, Critique and Audit for evidence, Layout and Typeset for hierarchy, Distill and Clarify for controls and copy, Onboard for first use and empty states, Adapt for portrait/landscape/wide changes, and Harden for interrupted and unavailable states. Used its craft floor as a check on the rendered concepts. Proposed frames are design evidence. Implementation, production Polish and owner approval are later steps.
- Applied the repository's [Design History workflow](https://github.com/usmaanalii/personal-tools/blob/edd4f5d173e46559bd963ac7dca6eba273c1bc82/docs/component-development.md#design-history) and [design skill catalogue](https://github.com/usmaanalii/personal-tools/blob/edd4f5d173e46559bd963ac7dca6eba273c1bc82/docs/design/SKILLS.md). Used Map User Journeys, the Accessibility skill with personal notes, and the UI UX Pro Max search catalogue as supporting checks. These local supporting references were not separately pinned by this audit.

## Current experience

{{evidence: baseline-phone-read, baseline-phone-more, baseline-phone-word}}

{{evidence: baseline-landscape-word, interaction-landscape-lookup}}

{{evidence: baseline-320-controls}}

### Priority findings

| ID  | Priority | Observed issue and user consequence                                                                                                                                                                                                                                      | V2 response and evidence                                                                                                                                                                                                                                                                                      |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | P1       | The guest landing shows the canonical page and “Show page controls”. It gives no cue that the Arabic itself opens a gloss. The app’s primary learning interaction relies on discovery by chance.                                                                         | One first-use cue beside the reading surface and a visible location. Baseline reader · First reading                                                                                                                                                                                                          |
| F2  | P1       | Vocabulary is behind “Show page controls” and “More”. The reader has to guess where learning and progress live.                                                                                                                                                          | Give Vocabulary a named destination one disclosure away from the focused Mushaf, and keep coverage near reading settings. Baseline More · Vocabulary                                                                                                                                                          |
| F3  | P1       | The word lookup covers the selected last word of 2:126 at 390 × 844. The side panel covers the first selected word of page 19 at 844 × 390. Readers lose the source line at the moment they need it.                                                                     | Keep the line visible as the meaning opens. On wide screens reserve a panel column. Portrait · Landscape · Wide proposal · Dense landscape proposal                                                                                                                                                           |
| F4  | P2       | Meaning competes with source, sign-in, Search Quran, Close and two word navigation actions. Two strong paging buttons pull attention from the gloss.                                                                                                                     | Lead with the word and contextual gloss. Make attribution and grammar one disclosure. Visual emphasis goes to the relevant next action. Guest lookup                                                                                                                                                          |
| F5  | P2       | “Sign in to learn” leaves the benefit unclear when meaning is already visible to guests.                                                                                                                                                                                 | “Sign in to track words”, with a return to the same word and a separate explicit mark action. Sign-in                                                                                                                                                                                                         |
| F6  | P1       | Dense page 19 exposes 146 sequential word buttons. ArrowLeft did not move between words in the inspected keyboard path. At 390 × 844, 32 word boxes had a dimension below 24 CSS px and 24 of those lacked geometric clearance. At 320 × 640 the figures were 51 and 44. | Provide a visible larger-target word view with keyboard traversal and stable return. Preserve the Mushaf. The geometry is evidence of crowding and calls for a standards review of the canonical-format exceptions. [WCAG 2.2 SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) |
| F7  | P2       | The direct chapter index and reader Find use different shells and entry labels. A web user entering on an existing link has to relearn how to reach the reader.                                                                                                          | Present Browse, Search Quran and Page within the same Find destination. Keep direct entry and browser Back. Find                                                                                                                                                                                              |
| F8  | P2       | The guest library repeats sign-in and gives little guidance on recording a first known word.                                                                                                                                                                             | Use one purposeful prompt and a path back to reading. For signed-in empty states, demonstrate how the list is populated. Guest Vocabulary                                                                                                                                                                     |
| F9  | P2       | The controls and paging actions are hidden by default. The swipe path worked in emulated Chrome, but its availability is hard to discover.                                                                                                                               | Show the location and labeled paging controls in standard mode. Make hiding chrome an explicit, reversible choice.                                                                                                                                                                                            |
| F10 | P2       | Search guidance emphasises a numeric reference even though Arabic and English are supported.                                                                                                                                                                             | Show all three accepted inputs inside Search Quran and keep the query visible during recovery. Search                                                                                                                                                                                                         |
| F11 | P1       | Opening controls on dense page 19 blocked hit-test centres for 19 words at 320 × 640 and 9 at 1440 × 900 in the sampled position. At the narrow size the header also covered much of the focused word.                                                                   | Reserve control space outside the reading area and test focus visibility. 320 px controls                                                                                                                                                                                                                     |

Additional technical findings and measurements are in the technical audit. Search failure, expired session, real save failures and assistive technology were coverage gaps in the guest review. They are design states, not claims of verified defects.

### What Impeccable surfaced

The independent critique scored **25/40**, with recognition and access to dense content the weakest areas. The deterministic detector reported zero primary findings on the source and guest reader at the tested phone and desktop sizes. A guest-library scan produced a line-wrap advisory. Browser and task walkthroughs found the important issues, including context occlusion and target crowding. That difference matters if the team uses Impeccable for design review. The detector is one piece of evidence, while the critique, manual interaction, and geometry measurements identify different failures.

The earlier design history recorded hidden word affordance and narrow lookup concerns. This run independently reproduced discoverability and context problems and added a measured dense-page finding. Prior scores were obtained on different scopes and should not be treated as a trend. The audit has no record of the owner's private gap list, so agreement with that list remains open. [Previous critique](https://github.com/usmaanalii/personal-tools/blob/edd4f5d173e46559bd963ac7dca6eba273c1bc82/apps/prototype/quran-vocabulary-tracker/design-history/vocabulary-reading-and-learning/evidence/2026-12-22-final-critique.md)

The current reader provides a recognisable Mushaf, traceable meanings, exact word links, focus return after closing lookup in the observed keyboard case, and working bilingual chapter navigation. Carry those functional strengths into the new design.

## Benchmarks

| Reference                    | What to borrow                                                                                                                                              | How it applies to the web design                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quran.com, web               | Deliberate reading and study views, word-by-word tools, script choice and navigation tied to an aayah.                                                      | Put Find and reading preferences within predictable reach. Let the reader switch between canonical Mushaf and accessible aayah view at the same reference. Keep browser Back, direct links and normal keyboard navigation. [Surah reader](https://quran.com/al-fatihah) · [Reading settings](https://quran.com/ms/explore/build-your-personalized-quran-experience)                                                                                     |
| Tarteel, native              | Testing is a deliberate activity with a clear prompt, a reveal and immediate feedback. The current reading or testing state is meaningful enough to resume. | If review is approved, give it a named web entry, explicit reveal, finish and resume. Keep the source aayah available after reveal. A long-press gesture, live recitation scoring or a microphone would be separate product decisions. This review used official documentation and storefront material. [Testing Mode](https://support.tarteel.ai/en/articles/16557456-test-your-quran-memorization-with-testing-mode) · [Tarteel](https://tarteel.ai/) |
| Quranic, vocabulary learning | Connect learned words to reading. Provide exercises with an observable end and clear progression.                                                           | Show the relationship between a known identity and word occurrences. If practice is added, start with a finite queue and self-assessment. Preserve a distinction between reader-marked status and practice outcomes. [Quranic](https://www.getquranic.com/)                                                                                                                                                                                             |

## Concepts compared

All three show the same reading and lookup task.

{{evidence: interaction-alternative-page, interaction-alternative-aayah, interaction-alternative-word}}

| Direction              | Advantages                                                                                                                                                                         | Trade-offs                                                                                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page with a word panel | Keeps print reading, location and lookup in one stable workspace. Good for quick guest lookup and repeat reading. The desktop reading area has space for the meaning alongside it. | Mobile has less vertical space while the meaning is open. Focus and scrolling must be checked against short landscape, zoom, and selected words at page edges. |
| Aayah study            | A clear vertical order at larger text sizes. Aayah and word targets can grow with the viewport, and keyboard scanning has fewer steps.                                             | It introduces a change of reading format. Use as an explicit accessible view linked to the same aayah rather than silently replacing the Mushaf.               |
| Dedicated word page    | Gives long glosses, attribution and grammar room. Deep links can open here when the user intends to study one occurrence.                                                          | Moving to a different page after each lookup increases round trips. Reserve the expanded view for deliberate study.                                            |

The direction exercise drew on publication margins, bilingual reference typography, index cards, botanical labels, annotated scores, map overlays and a field-guide annotation system. The last was assigned by the Impeccable seed `seed:7abb90fd67fab589` and appears here as a margin beside a stable reading surface. Orienteering's independent overlay held on clarity and informed the selected-word marker, applied only to the word's visual state. Dense web modules contributed aligned groups for the library. Crouwel's grid contributed a consistent alignment system. The gardens map reinforced distinct regions for reading and tools. Ornamental contour lines, tiny typography, constructed Arabic and map-like shapes were unsuitable for the task. The owner approved the reader scope recorded above.

## Journey and state inventory

Every entry below lists the visible result and how the reader reaches or leaves it. Page references and progress examples in the screen designs are fixtures.

| Surface                  | Entry, states and visible result                                                                                                                                                                                                                                                                                     | Transition or exit                                                                                                                                                                                                                  | Screen evidence                                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Read or resume           | First open starts at page 1 in the focused Mushaf with a dismissible word cue outside the print. A known checkpoint opens the saved page with controls tucked away. Direct page, aayah and word links take precedence over the checkpoint for that visit.                                                            | Deliberate reading pagination or page jump updates the checkpoint. Returning from Library or Search restores its own origin.                                                                                                        | [Mushaf reading first](#mushaf-reading-first) · [Read or resume](#read-or-resume)                                             |
| Reader load and format   | Reserve canonical page geometry during load. Show page-level Retry and Browse on failure. If the canonical font or page asset fails, offer accessible aayah text when available. Dense pages retain canonical lines.                                                                                                 | Retry only the failed content. Change reading layout at the same aayah. Test short landscape and larger text on real pages.                                                                                                         | [Reader loading and fallback](#reader-loading-and-fallback)                                                                   |
| Paging and jump          | Previous, labelled current page and Next are accessible without swipe. Page jump shows the valid 1–604 range, uses a numeric input, and displays an in-place error when invalid. Start and end disable impossible directions.                                                                                        | A successful jump commits the location. Cancel changes neither the page nor the checkpoint. Gesture is an optional shortcut with equivalent controls.                                                                               | [Page jump](#page-jump)                                                                                                       |
| Find a Surah             | Show Arabic, number, transliteration and opening page. Narrow by supported name or number. Show independent loading, no-match, load failure and retry.                                                                                                                                                               | Open the exact Surah start aayah, including Surahs starting partway through a page. Back restores the browse list, text and focus.                                                                                                  | [Browse Surahs](#browse-surahs)                                                                                               |
| Search Quran             | Accept Arabic, English and references. Show the scope, query, result count when available, and matching Arabic or source excerpt. For empty results, suggest testing spelling or the reference format. For coverage limitations, label partial results.                                                              | Reset clears the query and returns focus to input. Retry preserves text. Opening a result shows its aayah and a return action with scroll and focus restoration.                                                                    | [Search Quran](#search-quran)                                                                                                 |
| Inspect a word           | Inline pending state holds the selected occurrence, with contextual gloss and source when available. No gloss: “A meaning is unavailable for this word.” Network error: keep Arabic with Retry. Include exact aayah and word position.                                                                               | Next or previous changes word and updates the location, crossing page boundaries when possible. Close and Back restore focus to the word, or to the aayah control if the word is gone.                                              | [Word lookup and details](#word-lookup-and-details)                                                                           |
| Sign in                  | Guest can read and inspect a gloss. From a save intent, show the reference, Google and email flows, and a cancel path. Validation is inline. Submitted email opens check-email status and resend if supported. Expired confirmation links get a restart path.                                                        | Success returns to the original word or Library. Cancel returns to the previous state. Expired sessions preserve the intended context without promising a save.                                                                     | [Sign in and return](#sign-in-and-return)                                                                                     |
| Mark known and undo      | Eligible signed-in word offers “Mark as known”. Pending disables repeat submits. Confirmed status changes to Known with removal available. Save failure keeps prior confirmed state. Removal offers an inline Undo and an accessible status.                                                                         | Failure can retry the affected word. A conflicting newer update reloads the authoritative state and explains the outcome. Library row removal focuses the next surviving row or the list summary when empty.                        | [Mark known, remove and Undo](#mark-known-remove-and-undo)                                                                    |
| Coverage and preferences | Known highlighting toggle, per-page coverage denominator, excluded occurrence count. Ineligible identity cannot be marked known. If coverage cannot be verified, show unavailable with Retry where applicable.                                                                                                       | Preference stays set when page changes. Coverage updates after confirmed mutations. A failed coverage fetch leaves the Arabic and word meaning usable.                                                                              | [Reading settings and coverage](#reading-settings-and-coverage)                                                               |
| Vocabulary library       | Guest prompt, signed-in empty prompt, loading with stable layout, full list, zero filtered matches, failure, more results and pagination failure. Search Arabic or English. Group Recent, Surah or Root. Support chronological sorting, original Surah, grammatical type, exact root and annotation spelling choice. | Reset restores defaults and focuses search. Filter changes restart results and shareable settings persist. Failed pagination keeps loaded items. A grammar-source failure offers the supported alternate and retains other choices. | [Vocabulary library states](#vocabulary-library-states) · [Vocabulary filters and grouping](#vocabulary-filters-and-grouping) |
| Origins and unknown data | Word rows show known identity, gloss at the original occurrence and origin reference. No verified root and temporarily unavailable annotations have separate explanations. A word in multiple root groups counts once.                                                                                               | Opening an origin anchors to the exact word and keeps the reading checkpoint. Back restores state in the library. A stale origin can still show the saved entry with an explanation.                                                | [Saved words and their origins](#saved-words-and-their-origins)                                                               |
| Optional review          | Start a finite queue from known vocabulary, show position and prompt, reveal the gloss, then self-rate. Keep aayah context within reach. Show completion, empty queue and interrupted-session return.                                                                                                                | Resume an unfinished session with the same position. “Review again” and “I remembered” record the session result if approved. Known status changes through an explicit user action.                                                 | [Optional recall](#optional-recall)                                                                                           |

## Screen and UI state demonstrations

Each journey in the [inventory](#journey-and-state-inventory) has rendered examples. The figures show proposed screens and UI states with sample data. Use [Mushaf reading first](#mushaf-reading-first) for the latest reader layout. The journey figures specify the contents of the tools and their states. Figures that extend below a phone viewport show the full scrollable design. Use the groups below to find the relevant controls, transitions and recovery states.

- [Read or resume](#read-or-resume) · [Reader loading and fallback](#reader-loading-and-fallback) · [Page jump](#page-jump)
- [Browse Surahs](#browse-surahs) · [Search Quran](#search-quran) · [Word lookup and details](#word-lookup-and-details)
- [Sign in and return](#sign-in-and-return) · [Mark known, remove and Undo](#mark-known-remove-and-undo) · [Reading settings and coverage](#reading-settings-and-coverage)
- [Vocabulary library states](#vocabulary-library-states) · [Vocabulary filters and grouping](#vocabulary-filters-and-grouping) · [Saved words and their origins](#saved-words-and-their-origins)
- [Optional recall](#optional-recall)

### Read or resume

{{evidence: mushaf-phone-first, mushaf-phone-read, coverage-return-to-search}}

{{evidence: coverage-direct-word}}

### Reader loading and fallback

{{evidence: interaction-large-targets, coverage-reader-loading, coverage-reader-failure}}

{{evidence: coverage-reader-fallback}}

### Page jump

{{evidence: coverage-page-jump, coverage-page-invalid, coverage-paging-boundaries}}

### Browse Surahs

{{evidence: interaction-find-chapter, coverage-surah-filtered, coverage-surah-loading}}

{{evidence: coverage-surah-empty, coverage-surah-failure}}

### Search Quran

{{evidence: interaction-find-search, interaction-find-empty, coverage-search-ready}}

{{evidence: coverage-search-arabic, coverage-search-keyboard, coverage-search-loading}}

{{evidence: coverage-search-no-results, coverage-search-partial, coverage-search-failure}}

### Word lookup and details

{{evidence: interaction-lookup-guest, interaction-wide-lookup, interaction-landscape-lookup}}

{{evidence: coverage-word-details, coverage-word-loading, coverage-word-no-gloss}}

{{evidence: coverage-word-failure, coverage-word-ineligible}}

### Sign in and return

{{evidence: interaction-sign-in, coverage-sign-in-invalid, coverage-sign-in-sending}}

{{evidence: coverage-sign-in-email, coverage-sign-in-failure, coverage-sign-in-expired}}

{{evidence: coverage-session-expired, coverage-sign-in-library}}

### Mark known, remove and Undo

{{evidence: coverage-known-ready, coverage-known-pending, coverage-known-confirmed}}

{{evidence: coverage-known-save-failure, coverage-known-undo, coverage-known-removing}}

{{evidence: coverage-known-remove-failure, coverage-known-conflict}}

### Reading settings and coverage

{{evidence: interaction-known-coverage, coverage-coverage-unavailable, coverage-coverage-off}}

{{evidence: coverage-reader-known-mark}}

### Vocabulary library states

{{evidence: interaction-vocabulary-guest, coverage-library-empty, coverage-library-loading}}

{{evidence: coverage-library-no-matches, coverage-library-failure, coverage-library-loading-more}}

{{evidence: coverage-library-pagination-failure}}

### Vocabulary filters and grouping

{{evidence: interaction-vocabulary-library, coverage-library-filters, coverage-library-recent}}

{{evidence: coverage-library-surah, coverage-grammar-unavailable}}

### Saved words and their origins

{{evidence: coverage-library-roots-partial, coverage-origin-stale, coverage-library-remove}}

{{evidence: coverage-library-remove-last, coverage-origin-return}}

### Optional recall

This is a separate proposal for owner review.

{{evidence: coverage-review-prompt, coverage-review-answer, coverage-review-complete}}

{{evidence: coverage-review-empty, coverage-review-resume}}

## Acceptance for the next design round

1. Give a first-time guest the task “Find the meaning of this word.” Check that they discover selection and can close the meaning without losing their place.
2. Verify lookup on a bottom-line word at 390 × 844, a right-edge word at 844 × 390 and a dense page at 320 px. Check that marked Arabic, its reference and the gloss can be seen together. Test equivalence with wide desktop and with larger text.
3. Walk keyboard and assistive technology journeys through the Mushaf alternative, search, sign-in return, remove and Undo. Check focus visibility, announcements and logical order on real devices. Preserve Back and direct links on mobile Safari and Chromium.
4. Compare canonical screenshots and normalised word positions against the approved source on local and Linux Chromium in portrait and landscape. Use opening pages and dense pages. Verify there is no clipped glyph, diacritic, line or aayah marker.
5. Exercise signed-in pending/success/failure and partial sources in a controlled fixture. Verify counts, identity semantics, update propagation and checkpoint persistence. Confirm translator, font, source-credit and cache terms before release.
6. At rest, keep only the compact navigation strip and the dismissible first-use hint outside the page. At 320 × 640, 390 × 844, 844 × 390 and 1440 × 900, confirm zero overlap between the page and controls or meanings, including while scrolling and with safe-area insets. Open and close both panels. Keep the Arabic scale and line geometry stable, keep the selected line visible, and verify the original scroll position and focus return.
7. Decide whether the owner wants the v2 review feature. If so, define who can review, how the queue is chosen, whether sessions persist across devices, what outcomes are stored and how return to the Mushaf works.

The evidence appendix preserves the critique, audit scores and findings from the design review. The published copy uses a repository-relative path in the native report metadata.

## Verification of the design artifact

Opened the local HTML in Chrome at 320 × 640, 390 × 844, 844 × 390 and 1440 × 900 CSS px. Checked layout boundaries, Arabic line placement in the mockups, internal navigation and axe WCAG A/AA rules on the static design sheet at phone and desktop widths. The screen and UI state gallery extends the 390 × 844 concept with full scrollable frames where needed. Frames are visual specifications. Their illustrative controls do not demonstrate production interaction, accessibility conformance or performance. Captures are browser emulation.

Design history records this as a proposed design review related to the existing reading-and-learning decision in issue #195. It is not an implementation commitment on that issue.
