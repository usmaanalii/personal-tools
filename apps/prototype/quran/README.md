# Quran Translation & Grammar

[Open Quran Translation & Grammar](https://usmaanalii.github.io/personal-tools/quran-translation-grammar/) to find a verse, read its translation and study individual words. You can use all three without signing in.

## Open a chapter

1. Tap **Chapters**, then the magnifying glass beside the chapter list. Enter `The Opening`.
2. Tap **Al-Fātiḥah**. **Read** shows the Arabic and English together. Scroll down to continue through the chapter.

![Al-Fātiḥah in Read with a translation beneath each verse](screenshots/read.png)

At the bottom of **Read**, the left arrow opens the next page of verses or chapter. The right arrow goes back. On a chapter’s only page, both page arrows are disabled.

![Next chapter on the left and Previous disabled on the right in Al-Fātiḥah](screenshots/chapters.png)

## Open a study question

1. Sign in with the account you use for Quran Questions & Recall. In **Read**, tap the books icon for an aayah.
2. Open a question to read the answer. The list includes confirmed ranges covering that aayah. If a picture fails to load, its description remains available.
3. Tap **×** or press Escape to return to the same aayah. Choose **Open in Quran Questions & Recall** for the full entry and sources.

![The books icon in the toolbar for aayah 1:3](screenshots/study-toolbar.png)

![A question and its Arabic answer above the same reading position](screenshots/study-questions.png)

## Go straight to a verse

1. Tap the magnifying glass in the top bar. Enter `1:3` and submit. **Read** opens at the highlighted verse.
2. For a text search, enter an Arabic or English phrase instead. Tap a result to read it. Tap the magnifying glass again to return to the results.
3. Tap **Next results** for more matches. If a page expires or repeats, tap **Retry search** to start again with the same phrase.

## Look up a word

1. Tap the first Arabic word in `1:1`. **In this aayah** keeps the translation and available details for each stem above the tabs. **Grammar** opens first and separates the prefix from the stem. The reader loads grammar, Lane’s and Mufradāt together.
2. Tap **Lane’s** or **Mufradāt** to read available entries. A notice explains when several entries may match. Tap **Load more** for further matches. If the next page fails, earlier entries stay visible. Keyboard focus moves from **Load more** to **Retry dictionary** or **Retry Mufradāt** unless you’ve moved it elsewhere. Retrying loads only the affected source.
3. Tap the left arrow for the next word or the right arrow for the previous word. Tap **×** to return to the verse.

![Grammar for the opening word with the prefix and noun shown separately](screenshots/grammar.png)

## Compare the dictionary entries

Switch between **Hans Wehr**, **Lane’s** and **Mufradāt** to compare one source at a time. A match can have several meanings. Use the passage to decide which fits. When the dictionary only has related entries, expand **Related entries** to read them.

1. Open بِسْمِ in `1:1` and tap **Lane’s**. Read the excerpt under اِسْمٌ. Expand **More from Lane** for the full explanation and **Show source abbreviations** for citations. **Source notes** links to the original entries.
2. Switch to **Mufradāt**. The preview highlights الاسم in the article سما. Tap **Read full Arabic entry** for the surrounding paragraphs or **Where this appears** for the source pages. Try the second word of `2:2` and expand **Quran quotation** to see the passage containing الكتاب.
3. Open ٱلْكِتَٰبُ in `2:2` and tap **Lane’s**. Both matching readings appear before **Related entries**. Expand either **More from Lane** row to check its wording. **Load more Lane entries** reveals the next page.

![Lane’s excerpt for اِسْمٌ above More from Lane and Source notes](screenshots/lane.png)

![Mufradāt preview with الاسم highlighted in the article سما](screenshots/mufradat.png)

## Flag a dictionary issue

1. Sign in and tap بِسْمِ in `1:1`. Choose **Lane’s** and open **Flag for review**.
2. Enter a note such as “Compare the citations.” Tap **Save flag** and wait for **Flag saved to your account**. You can flag the same word separately in **Hans Wehr** and **Mufradāt**.
3. To change a note, open **Flagged for review** on that word. **Update flag** and **Remove flag** affect only this word in the selected dictionary.

![A saved Lane’s note for the first word of Al-Fātiḥah](screenshots/flag-note.png)

When signed out, flags stay in this browser profile. Anyone using that profile while signed out can see them. Signing in leaves existing browser flags on the device. Download them before clearing site data.

## Review dictionary flags across devices

1. Sign in on another device with the same account. In **Read**, tap **Review flags** beside the chapter name. **Open** lists your notes across the three dictionaries. Tap **Refresh** to see changes made elsewhere while the list is open.
2. Choose **Open aayah** to return to the passage. Tap the indicated word and select the dictionary to check the entry.
3. Return to **Review flags** and tap **Resolve** on the Lane’s note. The other two flags stay open. Choose **Resolved** to read the note again or **Reopen** it.

![Open flags from all three dictionaries for the same word](screenshots/review-flags.png)

![The resolved Lane’s note with a Reopen button](screenshots/resolved-flags.png)

**Download flags** in the list exports open and resolved flags to `dictionary-flags.json`. Inside a word, it exports just that signed-in flag or all browser flags when signed out. The file includes the dictionary, position, Arabic word, lookups, result status, loaded article IDs and note. Scan-only Hans Wehr reports have no entry ID. The file excludes definitions and account details.

## Look up a root in Hans Wehr

Sign in with an account that has a [private dictionary](../../../docs/architecture/quran-resource-sources.md#private-supabase-lookup) to see matching entries above the scan controls. You can expand the scan and compare it with the transcription in the same panel. Guests and accounts without entries can still use the scan.

1. Tap بِسْمِ in `1:1`, then **Hans Wehr**. The word meaning stays above the lookup. The root is سمو.
2. With an internet connection, tap **Show سمو here** to load Arabic Almanac in the dialog. If the scan is hard to read or fails to load, tap **Open سمو in a new tab**. Look under **Hans Wehr 4th ed.** and check the neighbouring pages.
3. Tap the left arrow to move to the next word. The previous scan closes. The reader offers a lookup for each distinct verified root and explains when no root is available.

![Hans Wehr lookup for سمو with options to show the dictionary here or open it in a new tab](screenshots/hans-wehr.png)

## Read Hans Wehr entries locally

1. Start the [local dictionary preview](../../../docs/prototype/reader.md#local-hans-wehr-preview). Open Al-Baqarah and tap ٱلْكِتَٰبُ in `2:2`, then **Hans Wehr**.
2. Read the meanings under **Reading match · kitāb**. Expand **Plural forms** for كتب, **Phrases and examples** for additional uses or **Original wording** to compare the transcription. **Other spellings and readings** includes _kuttāb_. Tap **Related entries** for other words under كتب or **Source and page scan** to check the printed dictionary.
3. Try صبر in `2:45`. When two headwords share a reading, the reader shows both. Expand **Related entries** for other words under the root. Tap **Read full entry** to expand a long preview.

![A sample definition for كتاب in the local Hans Wehr tab](screenshots/hans-wehr-local.png)

Screenshots use sample reader data. Translation wording may differ.
