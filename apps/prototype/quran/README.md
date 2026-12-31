# Quran Word Sources

**Tech investigation** · [Open Quran Word Sources](https://usmaanalii.github.io/personal-tools/quran-translation-grammar/)

Use this tool to compare data sources and try out formatting for other Quran prototypes. You can search as a guest. The former chapter reader’s address still works for account links.

## Look up a word

1. Enter **بسم** in **Arabic word** and tap **Search**, or tap **Try بسم**. The first occurrence opens at Al-Fātiḥah 1:1, word 1. The English meaning appears beside it.
2. Read the prefix and stem under **Grammar**. Tap the reference beside the Arabic word and choose Hūd 11:41, word 4. The meaning and analysis follow that occurrence.
3. Choose **Load more occurrences** when available. The list follows your spelling. Ordinary vowel marks on بِسْمِ are optional, but كتاب and كتٰب give different lists.

<img src="screenshots/search.png" alt="Arabic word field, source tabs and example search" width="280"> <img src="screenshots/grammar.png" alt="First occurrence of بسم with its English gloss, prefix and noun stem" width="280">

## Compare dictionary entries

1. Search for **بسم**. Choose **Lane’s** and open **More from Lane** for the full entry. **Source notes** identifies the source material.
2. Switch to **Mufradāt**. Open **Read more** for the Arabic article and **Where this appears** for its source. The word and occurrence stay selected.
3. To compare multiple Lane entries, search for **ٱلْكِتَٰبُ**. At 2:2, word 2, expand the matches or **Related entries**. A shared root alone does not establish the meaning in this aayah.

<img src="screenshots/lane.png" alt="Lane’s excerpt for the lemma اسم" width="280"> <img src="screenshots/mufradat.png" alt="Mufradāt article for سما and its Arabic excerpt" width="280">

## Read a translation and tafsir

1. Sign in and open **Menu → Profile**. Tap **Edit** beside **Translation and tafsir**. Choose a translation, a tafsir or both. Choose **None** to clear either default. Tap **Save changes** and wait for **Translation and tafsir saved.** These choices also apply in [Mushaf Reader](../mushaf-reader/README.md#read-a-translation-or-tafsir).
2. Return to Quran Word Sources and tap **Try بسم**. Saved works open under **Translations and tafsir**. Without defaults, expand that section and choose a work. Guests can use the same selectors.
3. Choose another work in a selector to replace it. To keep the first work visible, choose **Add translation** or **Add tafsir**. Choose **None** to remove a work. These changes leave your Profile defaults intact.
4. Change the occurrence to see the same works for its aayah. Commentary can cover several aayaat. Tap **Footnotes** for longer notes or **Read more** for the complete commentary. You can retry an unavailable work on its own.

<img src="screenshots/profile.png" alt="Translation and tafsir defaults in Profile" width="280"> <img src="screenshots/study.png" alt="Saved works open for aayah 1:1" width="280"> <img src="screenshots/compare.png" alt="Two English translations for the same aayah" width="280">

## Look up a root in Hans Wehr

1. Choose **Try بسم**, then **Hans Wehr**. Check the root سمو.
2. Choose **Show سمو here** or open the scan in a new tab. Both options send the selected root to Arabic Almanac. A suggested page may contain several entries.

<img src="screenshots/hans-wehr.png" alt="Hans Wehr root lookup and scan choices" width="280">

### Read Hans Wehr entries locally

With the [local dictionary preview](../../../docs/prototype/reader.md#local-hans-wehr-preview) configured, search for **ٱلْكِتَٰبُ** and select **Hans Wehr**. Compare the formatted entry with **Original wording** where available. Private dictionary text stays out of this guide.

## Flag a dictionary issue

1. Open **Lane’s** for **بسم**. Choose **Flag for review**, add a note and tap **Save flag**. A guest flag stays in this browser. Signed-in flags belong to your account.
2. When signed in, choose **Menu → Review flags**. **Open aayah** takes you to the saved word and dictionary. You can resolve or reopen flags and download the list.

<img src="screenshots/flag-note.png" alt="Flag note for a Lane entry" width="280"> <img src="screenshots/flags-menu.png" alt="Review flags at the top of the signed-in menu" width="280"> <img src="screenshots/review-flags.png" alt="Sample account queue with a flagged word and its dictionary" width="280">

See [how sources are selected and formatted](../../../docs/prototype/reader.md) and the [design decision](design-history/word-sources/decision.md).
