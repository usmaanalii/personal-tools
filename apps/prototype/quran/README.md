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

1. Tap the first Arabic word in `1:1`. **Grammar** shows the meaning and breaks the word into a prefix and a stem. The reader loads grammar, Lane and Mufradāt together.
2. Tap **Dictionary** or **Mufradāt** to read available entries. A notice explains when several entries may match. Tap **Load more** for further matches. If the next page fails, earlier entries stay visible. Keyboard focus moves from **Load more** to **Retry dictionary** or **Retry Mufradāt** unless you’ve moved it elsewhere. Retrying loads only the affected source.
3. Tap the left arrow for the next word or the right arrow for the previous word. Tap **×** to return to the verse.

![Grammar for the opening word with the prefix and noun shown separately](screenshots/grammar.png)

## Look up a root in Hans Wehr

Sign in with an account that has a [private dictionary](../../../docs/architecture/quran-resource-sources.md#private-supabase-lookup) to see matching entries below the scan controls. You can expand the scan and compare it with the transcription in the same panel. Guests and accounts without entries can still use the scan.

1. Tap بِسْمِ in `1:1`, then **Hans Wehr**. The word meaning stays above the lookup. The root is سمو.
2. With an internet connection, tap **Show سمو here** to load Arabic Almanac in the dialog. If the scan is hard to read or fails to load, tap **Open سمو in a new tab**. Look under **Hans Wehr 4th ed.** and check the neighbouring pages.
3. Tap the left arrow to move to the next word. The previous scan closes. The reader offers a lookup for each distinct verified root and explains when no root is available.

![Hans Wehr lookup for سمو with options to show the dictionary here or open it in a new tab](screenshots/hans-wehr.png)

## Read Hans Wehr entries locally

1. Start the [local dictionary preview](../../../docs/prototype/reader.md#local-hans-wehr-preview). Open Al-Baqarah and tap ٱلْكِتَٰبُ in `2:2`, then **Hans Wehr**.
2. Read the entries for كتاب. Tap **Read full entry** to expand a long definition. Tap **Show shorter entry** to collapse it.
3. Scroll down for other entries related to كتب. Tap the left arrow to move to the next word. Tap the right arrow to return to the book entries.

![The local Hans Wehr tab with a sample definition for كتاب and a Read full entry button](screenshots/hans-wehr-local.png)

Screenshots use sample reader data. Translation wording may differ.
