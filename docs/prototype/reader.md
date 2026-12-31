# Quran Word Sources and Quran Word & Root Coverage

[Run Prototype](../../apps/prototype/README.md#development) and open `quran-translation-grammar/` under **Technology investigations**. The address still handles account callbacks. Quran Word Sources replaces the chapter reader. Use this investigation to assess the available source data and try formatting changes before sharing them with other prototypes.

## Inspect a word

Search for one Arabic word, or choose **Try بسم**. The [lookup](../../apps/prototype/src/features/quran/use-coverage-lookup.ts) uses the same index as [Quran Word & Root Coverage](#quran-word--root-coverage). Word search ignores ordinary vowel marks and preserves spelling distinctions such as كتاب and كتٰب. It opens the first occurrence and loads additional positions on request. Switching positions keeps the current source selected.

**Translations and tafsir** supplements the word gloss with English translations and English or Arabic commentary from Quran Foundation. The [shared source selectors](../../apps/prototype/src/features/quran/aayah-sources.tsx) use the [supported works](../../packages/api-contracts/src/quran-explorer.ts) from the Quran.com Explorer study endpoint. Each request includes the aayah and work ID. A failure in one source leaves the others available. A commentary can cover a range of aayaat.

[Profile defaults](accounts.md#reading-preference) open automatically in Quran Word Sources. [Mushaf Reader](../../apps/prototype/mushaf-reader/README.md#read-a-translation-or-tafsir) requests the same works when the reader opens **Translation and tafsir** from a selected word. Readers can replace a work or compare several for the same aayah. Long commentaries start with an excerpt. Word lookup in Quran Word Sources still works if account preferences fail to load.

### Shared chapters and search

[Chapter names](../../apps/prototype/src/features/quran/use-chapters.ts) supplement the numeric reference. Search remains usable without them. The previous reader remains a test fixture for word and dictionary components. The public route loads [WordSources](../../apps/prototype/quran/word-sources.tsx).

Selecting a word [requests grammar, Lane and Mufradāt together](../../apps/prototype/quran/occurrence-dictionaries.ts). Switching tabs or reopening the word reuses a successful result. If the initial request failed or was cancelled, reopening the word starts a fresh request. Retrying a source requests only that source and preserves successful results.

- **Grammar** opens first. It shows prefixes, stems, suffixes and available root and lemma annotations. Some words have several stems. **Retry grammar** updates only the selected word without reloading the verse page. Leaving the panel cancels the retry. Recovery keeps the meaning visible and returns focus to the analysis if Retry still has focus.
- In **Lane’s** and **Mufradāt**, **Load more** follows that dictionary's cursor, then its next lookup. If a page repeats a cursor within a lookup, returns the wrong lookup index or changes revision, the reader keeps earlier entries and offers a retry. An expired cursor restarts that source.
- **Hans Wehr** offers a [hosted root lookup](../architecture/quran-resource-sources.md#hans-wehr-in-quran-word-sources) for each distinct stem root. Open Arabic Almanac here or in a new tab. Switching words closes the embedded page. Developers can also [read entries locally](#local-hans-wehr-preview).
- If **Load more** still has focus when a request fails, focus moves to that dictionary’s retry button. A successful retry returns focus to the dictionary if the button still has focus.
- A **Lemma match** identifies a headword. **Related to root** may include other words and senses. Neither tells you which sense fits the verse. Check [Lane provenance](../../supabase/functions/quran-reader/assets/data/lane/README.md#match-provenance-45) and [Mufradāt edition and licence](../../supabase/functions/quran-reader/assets/data/mufradat/README.md).

Use [Flag for review](../../apps/prototype/quran/README.md#flag-a-dictionary-issue) to save a note for one word and dictionary. Guests keep flags in the browser. Signed-in readers use **Menu → Review flags** to review, resolve, reopen and export their own flags across devices. Choose a flagged position to open that word on its dictionary tab. Browser flags stay separate.

Signed-in review requires the [dictionary flags migration](../../supabase/migrations/20261229094500_quran_reader_dictionary_flags.sql). Verify the migration and account isolation before release. To investigate an issue, compare the saved word position and article IDs with the pinned source. Use the root and lemma for missing entries. Reproduce the problem in a test before changing a rule and recheck the affected positions before resolving the flag.

### How the reader orders entries

The context strip shows the selected occurrence, the word and its gloss. The dictionaries compare stems against the loaded entries locally. **Related entries** starts closed, even when the only matches share a root. **Load more** opens the related results.

- **Hans Wehr** compares the vocalised lemma with printed readings at the start of an entry and marked alternatives. Ties stay visible. A derived verb section requires matching root, form number and vocalisation. The reader separates recognised leading plural forms and groups phrases after the printed divider. Expand **Original wording** to check a shortened reading against the transcription. **Source and page scan** opens the scan controls. They appear directly when there are no inline entries.
- **Lane’s** compares vowel marks, including dagger alif and final tanwin, within the loaded results. A reading found through a root lookup keeps its root label. The reader previews cross-references and excerpts when it recognises a break in the wording. **More from Lane** reveals the entry, including spelling notes and further senses. **Show source abbreviations** restores citation groups and printed sense markers. **Source notes** lists the original files. Expanding or retrying a page reveals related entries.
- **Mufradāt** highlights a matched spelling in the article’s prose. **Quran quotation** contains a quotation covering the exact word position. It opens by default when there’s no matching prose excerpt. An article with only a **Related word form** starts under **Related entries**. When there’s no excerpt or quotation, a matching headword opens with the first paragraph. Other articles stay folded. **Read more** shows the entire article. **Where this appears** links to the source and lists the pages.

These labels describe the evidence for displaying an entry. The reader leaves the choice of meaning to the person reading the aayah.

### Compare formatting

Arrow keys move tab focus. Enter or Space activates a tab. For repeatable comparisons use بسم at 1:1:1 for split grammar and the Mufradāt quotation, or ٱلْكِتَٰبُ at 2:2:2 for multiple Lane entries. Change the relevant source renderer and rerun its fixtures alongside the [search integration checks](../../apps/prototype/quran/word-sources.test.tsx). Keep source wording, attribution and distinctions between lemma and root matches.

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
