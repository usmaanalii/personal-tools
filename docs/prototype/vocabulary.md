# Quran Vocabulary Tracker

[Start Prototype](../../apps/prototype/README.md#development) and open `quran-vocabulary-tracker/` to read and look up words. The page is saved on this device. Learning and the [Vocabulary library](#review-saved-words) require sign-in and the [learning flag](#enable-learning).

## Read and find a passage

Select an Arabic word to see its reference and meaning. The **Word meaning** panel
sits below the Mushaf in portrait and beside it on wider landscape screens.
Previous and next move between words, including across pages. Use Tab to enter
the Mushaf and the arrow keys to move between words. Close the panel or press
Escape inside it to return focus to the selected word. Direct
word links open the same occurrence.
If the browser blocks storage, you can still read and look up words. The reader
warns you when it cannot save your place.

Tap the page margin to show or hide the floating controls. Keyboard users can
Tab to the sliders icon and activate **Show controls**. Use the chevrons to
turn pages or select the page number to jump. The bottom tray includes **Find**
for browsing and search, and **Vocabulary** when learning is enabled.
The top tray lets you switch between **Page view** and **Aayah view**. Aayah view uses
larger word buttons and supports Up and Down within an aayah. Switching layouts
retains the selected passage and word. **Reading settings** contains the layout
and highlighting controls and page coverage.

Word details link to the QUL translation source and licence. Check [#204](https://github.com/usmaanalii/personal-tools/issues/204) before publishing uses that need additional permission.
The [guest reading brief](../../apps/prototype/PRODUCT.md) describes the intended experience.

The reader downloads **Find** the first time you open it. If the download
fails, choose **Back to reading** to stay on the same page. Refresh the page
to try **Find** again.

Open **Find**, then **Surahs**, to use the Arabic-first chapter list, or visit
`/quran-vocabulary-tracker/surahs/`, to find a Surah by number, Arabic name or
transliteration. Selecting a chapter opens its QUL page and highlights its
first word. Browser Back returns to the chapter list. Chapter browsing uses the
Quran reader's chapter service and retries if that request fails.

Open **Search Quran** in Find or from the word panel to find Arabic or
English text or enter a reference such as `1:3`. A result opens its QUL page and
marks the aayah’s number. **Back to results** and browser Back restore the in-reader query and focus the chosen result.
The direct `/quran-vocabulary-tracker/search/` route supports shareable search addresses.
Both use the Quran reader service and show its coverage and retry states.

## Learn a word

Reveal the controls and choose **Sign in**. Signing in from the word panel preserves the selected occurrence and offers **Back to the word**. You choose whether to mark it as known after returning.

Signed-in readers can mark a translated word as known from Word details.
Equivalent occurrences share that status across pages. **Highlight known
words** controls the underline while the word keeps its accessible Known
description. Remove a word to reveal **Undo removal**, or mark it again to save
a new learning occurrence. If a newer change prevents undo, the reader explains
what happened and refreshes the word's status. Progress also refreshes when the
reader regains focus.

**Reading settings** shows how many word occurrences on the page are known,
verified and unverified. The coverage percentage divides known occurrences by
all occurrences on the page, including unverified ones. Coverage is unavailable
when no words can be verified or the status request fails.

## Review saved words

Open **Vocabulary** from the reading controls, or visit
`/quran-vocabulary-tracker/library/` under the Prototype base path. The library counts
learned identities and shows each word with the English meaning at its original
occurrence. Use **Load more words** to continue through the current view. Open
the origin link to see that word in the QUL reader. This visit leaves your saved
reading page in place. **Back to Vocabulary** returns to the filtered library
when the browser supplies the original library address, even after you move
to another word. Search in Arabic or English and switch between
**Recent**, **By surah** and **By root**. Open **Sort and filter** to change
the order or narrow the list by original Surah, grammatical type or exact
Arabic root. In **Sort and filter**, use **Grammar matching** to switch from the
default **Quran.com spelling** to **Printed spelling**. The selection
changes grammatical filters and root groups. Switching restarts the results
at the first page. These settings are kept in the URL. If the library fails
to load from a QUL link, choose **Use Quran.com spelling** to keep the other
search settings.
Use **Reset** beside **Sort and filter** to clear the search and restore the
default view. Remove a word from the library and use **Undo removal** to restore
its original learning context. When the word reappears, focus returns to its
Remove button unless you’ve already moved to another control. If the filters
hide the restored word, focus returns to search instead. A failed Undo leaves
the current search running. If a newer change superseded the removal, the
library refreshes the filtered results and withdraws Undo.

The server filters and groups the full library using Quranic Arabic Corpus
annotations verified where you first learned each word. With either spelling
source, **Particle** matches a particle, preposition or conjunction tagged as
a stem. The article in ٱلْحَمْدُ (1:2:1) and the prefixed conjunction in
وَيُقِيمُونَ (2:3:4) don’t qualify those words for **Particle**.

**Noun** and **Verb** still use all annotated segments. **Noun** includes
pronouns and adjectives. For example, إِنَّهُمْ (2:12:2) matches **Particle**
for its stem and **Noun** for its attached pronoun. A word can match several
types or appear in several root groups while counting as one learned word.
Its original meaning and saved identity stay tied to the learning record.

Words without a verified root have their own group. Words whose annotations are
temporarily unavailable stay visible in linguistic searches and appear in a
separate root group. The endpoint serves private results with `Cache-Control: no-store`.

## Enable learning

Follow [Learning setup](../architecture/quran-vocabulary-identities.md#local-and-hosted-setup) and [publish the private catalogue](../architecture/quran-vocabulary-identities.md#publish-the-private-library-catalogue) before deploying the function. Verify signed-in search before publishing the client. Use the [Learning client](reader.md#call-the-api) to read statuses or a library page. It supplies the default sort. Older clients that send only a limit or cursor receive ordinal pages.

Use [Profile → Reading](accounts.md#reading-preference) to change editions. Vocabulary uses the page indexes for QUL and verifies word references against the numbered page service for Quran Foundation.

When regenerating assets, update the [1421H index](../../apps/prototype/src/features/mushaf/qul-page-starts.json) or [1405H index](../../apps/prototype/src/features/mushaf/qul-1405h-page-starts.json) with the first word reference on each page in order.

Use **Prototypes / Quran Vocabulary Tracker** in Storybook to check layouts, settings, navigation, sign-in and learning with sample data.
