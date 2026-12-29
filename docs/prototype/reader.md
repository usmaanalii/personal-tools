# Quran Translation & Grammar and Quran Word & Root Coverage

[Run Prototype](../../apps/prototype/README.md#development) and open `quran-translation-grammar/` to read or search the Quran with M.A.S. Abdel Haleem’s English translation. For a source lookup without a reading session, use [Quran Word & Root Coverage](#quran-word--root-coverage).

## Find a verse

**Chapters** searches chapter names and meanings. **Search** accepts a reference such as `1:3` or up to 100 trimmed characters of Arabic or English. Select a result to focus and highlight the verse in **Read**. Search marks verified whole Arabic words and phrases. A total appears only for Arabic searches with complete, consistent counts. Limited coverage can leave a page empty with **Next results** still available.

Changing views preserves the reading position and search results for this visit. Back and Forward revisit pages. A fresh load starts at the first available chapter.

If you move focus to another control while a search result loads, focus stays on that control. Leaving **Read** cancels the pending jump to the verse.

### Shared chapters and search

Reader and Vocabulary share [chapter loading and retries](../../apps/prototype/src/features/quran/use-chapters.ts). Each route supplies its own controls and list to the [chapter browser](../../apps/prototype/src/components/chapter-browser.tsx). The [search panel](../../apps/prototype/src/features/quran/search/search-panel.tsx) retains the query and results for the visit and retries the exact failed request.

In [the reader](../../apps/prototype/quran/), `use-reader.ts` handles verse loading, retries and pagination. `quran-reader.tsx` manages view changes and focus. `reading-navigation.tsx` renders the controls. Reader and Vocabulary use [the same calculation](../../apps/prototype/src/features/quran/reading-location.ts) to find the API page containing an aayah.

## Inspect a word

Tap an Arabic word or press Enter or Space on it. Word meanings and transliteration come with the verse. Quran Foundation supplies the word gloss separately from the verse translation. If word data fails validation, the whole verse stays readable. Verse-end markers have no action.

The three indicators below each word show Corpus, Lane and Mufradāt from left to right. A filled circle means verified analysis or an indexed match. A hollow circle can mean missing, unknown or temporarily unavailable data. The accessible description distinguishes these outcomes. An index match does not guarantee a readable entry. [Design record](../../apps/prototype/src/app/design-history/reader-interactions/decision.md)

Selecting a word [requests grammar, Lane and Mufradāt together](../../apps/prototype/quran/occurrence-dictionaries.ts). Switching tabs or reopening the word reuses a successful result. If the initial request failed or was cancelled, reopening the word starts a fresh request. Retrying a source requests only that source and preserves successful results.

- **Grammar** opens first. It shows prefixes, stems, suffixes and available root and lemma annotations. Some words have several stems. **Retry grammar** updates only the selected word without reloading the verse page. Leaving the panel cancels the retry. Recovery keeps the meaning visible and returns focus to the analysis if Retry still has focus.
- In **Lane’s** and **Mufradāt**, **Load more** follows that dictionary's cursor, then its next lookup. If a page repeats a cursor within a lookup, returns the wrong lookup index or changes revision, the reader keeps earlier entries and offers a retry. An expired cursor restarts that source.
- **Hans Wehr** offers a [hosted root lookup](../architecture/quran-resource-sources.md#hans-wehr-in-quran-translation--grammar) for each distinct stem root on the public site. Choose **Show** to load Arabic Almanac in the dialog or open it in a new tab. Switching words closes the embedded page. There is no fourth availability indicator because the host can only suggest a page. Developers can also [read entries locally](#local-hans-wehr-preview).
- If **Load more** still has focus when a request fails, focus moves to that dictionary’s retry button. A successful retry returns focus to the dictionary if the button still has focus.
- A **Lemma match** identifies a headword. **Related to root** may include other words and senses. Neither tells you which sense fits the verse. Check [Lane provenance](../../supabase/functions/quran-reader/assets/data/lane/README.md#match-provenance-45) and [Mufradāt edition and licence](../../supabase/functions/quran-reader/assets/data/mufradat/README.md).

Use [Flag for review](../../apps/prototype/quran/README.md#flag-a-dictionary-issue) to save a note for a word in a specific dictionary. Guests keep flags in the browser. Signed-in readers use **Read → Review flags** to review, resolve, reopen and export their own flags across devices. Opening or refreshing the list fetches the latest account data. Browser flags stay separate.

Signed-in review requires the [dictionary flags migration](../../supabase/migrations/20261229094500_quran_reader_dictionary_flags.sql). Verify the migration and account isolation before release. To investigate an issue, compare the saved word position and article IDs with the pinned source. Use the root and lemma for missing entries. Reproduce the problem in a test before changing a rule and recheck the affected positions before resolving the flag.

### How the reader orders entries

**In this aayah** keeps the word translation and each stem’s available part of speech, dictionary form and root above the tabs. The reader compares the stems against the loaded entries locally. **Related entries** starts closed, even when the only matches share a root. **Load more** opens the related results. The reader leaves the choice of meaning to you.

- **Hans Wehr** compares the vocalised lemma with printed readings at the start of an entry and marked alternatives. Ties stay visible. A derived verb section requires matching root, form number and vocalisation. The reader separates recognised leading plural forms and groups phrases after the printed divider. Expand **Original wording** to check a shortened reading against the transcription. **Source and page scan** opens the scan controls. They appear directly when there are no inline entries.
- **Lane’s** compares vowel marks, including dagger alif and final tanwin, within the loaded results. A reading found through a root lookup keeps its root label. The reader previews cross-references and excerpts when it recognises a break in the wording. **More from Lane** reveals the entry, including spelling notes and further senses. **Show source abbreviations** restores citation groups and printed sense markers. **Source notes** lists the original files. Expanding or retrying a page reveals related entries.
- **Mufradāt** highlights a matched spelling in the article’s prose. **Quran quotation** contains a quotation covering the exact word position. It opens by default when there’s no matching prose excerpt. An article with only a **Related word form** starts under **Related entries**. When there’s no excerpt or quotation, a matching headword opens with the first paragraph. Other articles stay folded. **Read more** shows the entire article. **Where this appears** links to the source and lists the pages.

These labels describe the evidence for displaying an entry. The reader leaves the choice of meaning to the person reading the aayah.

### Navigate the dialog

Arrow keys move tab focus. Enter or Space activates a tab. Previous and Next preserve the active tab across words in the same surah. When crossing pages, [word selection](../../apps/prototype/quran/use-word-selection.ts) commits the new page and word together after validation. A failed move keeps the word selected and offers Retry. Leaving Read or closing cancels a pending move.

One [dialog](../../apps/prototype/quran/word-dialog.tsx) stays mounted outside the verse list. Close or Escape returns focus to the latest connected word. If the target disappears and focus is lost, the chapter heading receives focus. The word summary stays visible while the active panel scrolls. Reopening starts on Grammar.

## Local Hans Wehr preview

Use Node 24 and a [configured local reader](../../apps/prototype/README.md#development). Keep the [reviewed SQLite file](../architecture/quran-resource-sources.md#local-transcription) outside the workspace. From the repository root, supply its absolute path to the development server.

```sh
HANS_WEHR_DATABASE=/absolute/path/to/hanswehr.sqlite pnpm --filter prototype dev --host 127.0.0.1
```

Open the local `quran-translation-grammar/` route. In **Hans Wehr**, the [inline reader](../../apps/prototype/quran/README.md#read-hans-wehr-entries-locally) shows headword matches and related entries. A missing match and a failed lookup have separate messages. **Retry Hans Wehr** retries failed lookups while keeping successful results visible.

The development server reads the file once and serves matching entries to same-origin requests on loopback. Restart without `HANS_WEHR_DATABASE` to use the [account’s private Supabase dictionary](../architecture/quran-resource-sources.md#private-supabase-lookup). If permission is refused, stop the preview, remove the local file and follow [#271](https://github.com/usmaanalii/personal-tools/issues/271).

## Call the API

Use the [Reader client](../../apps/prototype/src/features/quran/reader-client.ts) for public content.
Pass your project's `supabaseUrl` and `supabasePublishableKey` in `config`.
The client needs no session. It fetches one page at a time.

```ts
import { createReaderClient } from '@prototype/src/features/quran/reader-client'

const reader = createReaderClient(config)
const page = await reader.verses(2, 1, { signal })
if (page.nextPage !== null) {
  // Request the next page when the reader advances.
  await reader.verses(2, page.nextPage, { signal })
}
```

For a signed-in account, the [Learning client](../../apps/prototype/quran-vocabulary-tracker/learning-client.ts)
works independently or alongside Reader. Bind the token callback to that account
and cancel outstanding reads when the account changes.

```ts
import { createLearningClient } from '@prototype/quran-vocabulary-tracker/learning-client'

const learning = createLearningClient(config, () => getAccessToken(accountId))
const statuses = await learning.getPageStatus(['2:1:1', '2:2:1'], signal)
const library = await learning.getLibraryPage({ limit: 20 }, signal)
```

Status reads split large pages into batches and preserve occurrence order.
Missing results count as unresolved. A failed batch rejects the whole read.
Pass the library's non-null `nextCursor` as `cursor` with the same filters to
continue. Handle `VocabularySessionExpiredError` by offering sign-in again.

Inside Prototype, the [configured Reader helpers](../../apps/prototype/src/features/quran/quran-api.ts)
read the app's environment for you. Pass an `AbortSignal` with each read.

| Call                                                                     | Result                                                                |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `getVersePage({ chapter: 2 }, signal)`                                   | First page of text, translation, attribution and the next page number |
| `getVersePage({ chapter: 2, page: 3, include: ['words'] }, signal)`      | Verse text with word data when available                              |
| `getWordOccurrence(reference, signal)`                                   | One word and its attributed translation status                        |
| `getWordOccurrence(reference, signal, { include: ['grammar', 'lane'] })` | One response with independently reported grammar and Lane results     |

Use a reference such as `{ chapter: 2, verse: 1, position: 1 }`. Request
`mufradat` independently or alongside the other sections. Each dictionary
returns its own lookups. To continue a Lane page, pass `include: ['lane']`,
`laneLookup` and the non-null `laneCursor` from that result's `lookup` and
`nextCursor`. Keep the same reference. The client never follows these
continuations automatically. Read each section’s status before using its data.
The existing interactive Reader uses `getVerses` for its full set of indicators.

See the [v3 contract](../architecture/edge-function-contracts.md#quran-reader-v3) for paths and source statuses. When a search cursor expires or points back to a page already visited in the same search, **Retry search** starts again at the first page.

## Quran Word & Root Coverage

Open `/quran-word-root-coverage/` under the Prototype base path. The lookup uses the v3 `/word-root-coverage` route. The overview compares pinned Corpus positions, direct dictionary roots, and historical Quran Foundation joins. Coverage counts reproduce with `python3 supabase/functions/quran-reader/assets/scripts/quran-data/coverage-summary.py apps/prototype/quran-word-root-coverage/quran-coverage-counts.json`. Only the aggregate and source notices enter the browser build.

Word form lookup uses NFC, removes tatweel and Arabic marks U+064B–U+0652, and collapses whitespace. It preserves hamza, weak letters, alif wasla, and the source spelling in results. Root lookup uses NFC and exact root spelling. Dictionary selection uses the exact imported lemma and root, with an explicit lemma override taking precedence even when empty.

**Load more occurrences** continues the submitted word lookup, even if you edit the form. If the next page fails, repeats a position or cursor, or conflicts with the reported total, the earlier positions stay visible. Retry the same page or use **Restart lookup** to fetch the first page again. If the server rejects an expired cursor, only **Restart lookup** is available. It preserves your edits. Submit the form to start a new lookup.

For local lookup, run `pnpm --filter edge-functions reader:assets`. Serve the [Reader function](../../supabase/functions/quran-reader/README.md#configuration) with access to those files, point `VITE_SUPABASE_URL` to the local gateway and allow the browser origin through `QF_ALLOWED_ORIGINS`. Coverage uses pinned data without Foundation credentials.

The lookup is for noncommercial use. See the source notices on the page and the [lookup publication record](../../supabase/functions/quran-reader/README.md#data-coverage-lookup-68) for the response fields, source terms and release checks.

## Check changes

Use [page tests](../../apps/prototype/quran/) for loading, cancellation, stale results, pagination and recovery. Use the [browser suite](../../apps/prototype/tests/prototypes/quran/) for native focus, Escape, scroll, long entries and narrow layouts. The local tests use fixtures. Check hosted services, physical safe areas, zoom and screen readers separately.

For earlier decisions and verification limits, see [chapter browsing](../../apps/prototype/quran/chapter-browsing-journeys.md), [word meanings](../../apps/prototype/quran/word-meaning-journeys.md), [word selection](../../apps/prototype/quran/word-selection-verification.md) and [dialog migration](../../apps/prototype/quran/word-dialog-verification.md).
