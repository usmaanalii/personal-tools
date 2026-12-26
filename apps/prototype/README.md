# Prototype

Run `pnpm --filter prototype typecheck` to check browser code, scripts, Playwright configuration and tests. Use `pnpm typecheck:all` from the workspace root to include Next.js and shared UI stories.

Vocabulary, Study Library and the Recitation Book use TanStack Query for authenticated reads. Each account screen has its own in-memory cache. The reader refreshes known words on focus and when restored from browser history. The library also refreshes on history restoration. Saves update or refresh the affected results after confirmation. See [state ownership](../../docs/application-architecture.md) for the cache rules.

For a new signed-in prototype, pass the active account ID and `getAccountAccessToken` to the client that needs them. The [session adapter](src/app/supabase-auth.ts) checks that the session still belongs to that account before returning a token. Each feature can use this check independently of Vocabulary.

Use the [shared icons and action labels](../../packages/ui/README.md#icons-and-actions) in each prototype. Give icon-only actions a specific accessible name and a 44px target. Keep the words when people need to know the destination, consequence or item they are choosing.

| Prototype                                           | Action treatment                                                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Mushaf Reader                                       | Use chevrons and a close icon. Keep the page number and source visible.                                            |
| Recitation Book                                     | Name the destination beside the back arrow. Keep page numbers, review marks and practice actions legible.          |
| Study Library                                       | Use icons for edit, favourite and close. Keep **Add follow-up**, **Undo removal** and **Remove question** visible. |
| Quran reader                                        | Use icons for paging and bookmarks. Keep chapter names, verses and recovery instructions visible.                  |
| Qur’an data coverage                                | Use a search icon to submit. Name the scope of reset and retry actions.                                            |
| Vocabulary reader, Surahs, search and learned words | Use the compact reader controls. Keep learning decisions, search results and view names visible.                   |

The catalogue includes the [Lucide and Feather notices](public/lucide-LICENSE.txt).

## Quran vocabulary reader (work in progress)

Open `/quran-vocabulary/` under the Prototype base path to inspect the current
reader. Select an Arabic word to see its reference and meaning. The **Word meaning** panel
sits below the Mushaf in portrait and beside it on wider landscape screens.
Previous and next move between words, including across pages. Use Tab to enter
the Mushaf and the arrow keys to move between words. Close the panel or press
Escape inside it to return focus to the selected word. Direct
word links open the same occurrence. The reader saves the current page locally.
If the browser blocks storage, you can still read and look up words. The reader
warns you when it cannot save your place.

Tap the page margin to show or hide the floating controls. Keyboard users can
Tab to the sliders icon and activate **Show controls**. Use the chevrons to
turn pages or select the page number to jump. The bottom tray includes **Find**
for browsing and search, and **Vocabulary** when learning is enabled.
The top tray lets you switch between the Mushaf and **Aayah view**. Aayah view uses
larger word buttons and supports Up and Down within an aayah. Switching layouts
retains the selected passage and word. **Reading settings** contains the layout
and highlighting controls and page coverage.

Word details link to the QUL translation source and licence. Release of uses
that depend on permission is tracked in [#204](https://github.com/usmaanalii/personal-tools/issues/204).

The reader downloads **Find** the first time you open it. If the download
fails, choose **Back to reading** to stay on the same page. Refresh the page
to try **Find** again.

Open **Find**, then **Surahs**, to use the Arabic-first chapter list, or visit
`/quran-vocabulary/surahs/`, to find a Surah by number, Arabic name or
transliteration. Selecting a chapter opens its QUL page and highlights its
first word. Browser Back returns to the chapter list. Chapter browsing uses the
Quran reader's chapter service and retries if that request fails.

Open **Search Quran** in Find or from the word panel to find Arabic or
English text or enter a reference such as `1:3`. A result opens its QUL page and
marks the aayah’s number. **Back to results** and browser Back restore the in-reader query and focus the chosen result.
The direct `/quran-vocabulary/search/` route supports shareable search addresses.
Both use the Quran reader service and show its coverage and retry states.

Storybook's **Prototypes / Quran vocabulary** includes the focused reader,
Aayah view, Reading settings, Word details, Find, chapter browsing, sign-in and Vocabulary.
The examples use local pages and sample glosses.

The Prototype home, Mushaf Reader and vocabulary preview link to the dedicated
`/sign-in/` entry. In the vocabulary reader, reveal the controls and select
**Sign in**. Sign-in from the word panel preserves the
exact word and offers **Back to the word**. Google and email use the existing
Quran callback. After signing in, use the word panel to explicitly mark the word as known.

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

Open **Vocabulary** from the reading controls, or visit
`/quran-vocabulary/library/` under the Prototype base path. The library counts
learned identities and shows each word with the English meaning at its original
occurrence. Use **Load more words** to continue through the current view. Open
the origin link to see that word in the QUL reader. This visit leaves your saved
reading page in place. **Back to Vocabulary** returns to the filtered library
when the browser supplies the original library address, even after you move
to another word. Search in Arabic or English and switch between
**Recent**, **By surah** and **By root**. Open **Sort and filter** to change
the order or narrow the list by original Surah, grammatical type or exact
Arabic root. In **Sort and filter**, use **Grammar matching** to switch from the
default **Quran.com spelling** to **QUL Mushaf spelling**. The selection
changes grammatical filters and root groups. Switching restarts the results
at the first page. These settings are kept in the URL. If the library fails
to load from a QUL link, choose **Use Quran.com spelling** to keep the other
search settings.
Use **Reset** beside **Sort and filter** to clear the search and restore the
default view. Remove a word from the library and use **Undo removal** to restore
its original learning context.

The server filters and groups the full library using Quranic Arabic Corpus
annotations verified at the original learning occurrence. Categorisation
uses all annotated segments. The noun
filter includes nominal categories such as pronouns and adjectives. The
particle filter includes prepositions and conjunctions. A word can match
several types or appear in several root groups while counting as one learned
identity. The original meaning and saved identity remain tied to the learning record.

Words without a verified root have their own group. Words whose annotations are
temporarily unavailable stay visible in linguistic searches and appear in a
separate root group. The endpoint serves private results with `Cache-Control: no-store`.

Use `client.getLibraryPage({ limit: 20 }, signal)` to read recent words with
chapter options and annotation status. Pass the same filters and the returned
`cursor: page.nextCursor` for another page when the cursor is non-null. The
client supplies the default sort. The HTTP route still supports ordinal pages
for older clients that send only a limit or cursor.

The reader and library use the learning feature flag and authenticated
`v1/me/learned-words` routes. Apply the search migrations and load the private
catalogue and QUL annotations before deploying the Edge Function. Verify the search route before
publishing the client. [Catalogue preparation and release](../../docs/architecture/quran-vocabulary-identities.md#publish-the-private-library-catalogue)

If the QUL edition is replaced, update
`src/features/mushaf/qul-page-starts.json` with the first word reference of
each page in page order. The infrastructure test checks origin links against
every word in the published page files.

Learning requires the vocabulary Edge Function and its private source files.
See the [vocabulary identity guide](../../docs/architecture/quran-vocabulary-identities.md)
for local setup and the data publication requirements.

The homepage groups the Mushaf Reader, Quran reader, Quran Vocabulary, Recitation Book and Study Library under **Prototypes**. **Developer tools** links to data coverage and Storybook. Build the complete directory with `pnpm build:pages` and serve it with `node apps/prototype/tests/infrastructure/serve-dist.mjs`.

The reader loads chapters and paginated Arabic verses with the English translation by M.A.S. Abdel Haleem through the Supabase `quran` Edge Function. Bookmarks last for the current session; audio and reading progress are not connected. The Pages workflow publishes frontend changes from `main`.

The homepage and lazy-route loading shells use shared typography, surfaces, focus and spacing. Navigation cards have larger text and use the default guide without Quran-specific decoration. Each loading shell names its destination, announces progress with a polite status and links back to the homepage. The route-specific loading text is unchanged. Ordinary presentation uses Tailwind in each component. `src/app/styles.css` generates utilities once for the app, excluding test and story sources. The shared shell utility classes apply the document baseline only while a prototype shell is mounted. Prototype layouts and content remain app-owned. No dependencies or configuration values were added for #27.

Storybook’s **Prototypes** group includes live page links and examples of reader and study states. **Themes** contains foundations, shared components and presentation examples.

The Quran reader opens in **Read**. **Search** accepts chapter and verse references such as `1:3`. It also finds Arabic and English text across the chapters available in the reader, including all 114 chapters in production. Selecting a result opens the verse in Read, focuses it and briefly highlights it. **Chapters** contains chapter search, and **Bookmarks** lists saved chapters and verses. Navigation stays at the top on all screen sizes. Read uses the document scroll and keeps the chapter heading compact. Page and chapter controls, translation credits, the word-source legend and source links follow the verses.

Search accepts up to 100 characters after trimming spaces at either end. Arabic search shows a matching aayah total when the reader has complete coverage and the provider's page data supports the count. Limited and unknown coverage are identified in Search. A page without readable results can still offer **Next results**. The reader highlights verified whole Arabic words or phrases in the original Uthmani text. Keyboard focus moves to the results when advancing a page or retrying a search.

All four views share the static `/quran/` entry point. Switching to Chapters or Bookmarks and back preserves the selected chapter, page and scroll position. Search retains its query, results and scroll position during the current visit. Selecting a chapter opens its first page. Selecting a saved verse opens its page and focuses the verse's bookmark control. The browser's Back and Forward buttons traverse page visits. A fresh load or refresh starts in Read at the first available chapter. Search and bookmarks belong to the current reader visit.

Quran Reader and Vocabulary share chapter loading and retries through [useChapters](src/features/quran/use-chapters.ts). The [chapter browser](src/components/chapter-browser.tsx) receives its controls and list from each route. The [search panel](src/features/quran/search/search-panel.tsx) keeps the query and results for the current visit and retries the exact failed request. `src/features/quran/quran-api.ts` validates responses from the Quran function for the reader and Data Coverage.

In `quran/`, `use-reader.ts` owns verse loading, retries and pagination. `use-reader-bookmarks.ts` stores chapter IDs and saved verses with their translations. `quran-reader.tsx` owns destination changes and verse focus. `reading-navigation.tsx` renders the page and chapter controls. `reading-location.ts` shares verse page calculation and word occurrence identity across reading, rendering and word navigation. Shared Skeleton placeholders respect reduced motion. The reader announces loading and offers retry actions for failed chapter and verse requests. Chapter choices use the available API catalogue. The [chapter browsing state inventory](quran/chapter-browsing-journeys.md) records the earlier layout.

`pnpm --filter @scratch-pages/ui storybook` opens the shared catalogue. Place a new prototype’s MDX entry in the [Storybook catalogue](../../packages/ui/.storybook/prototypes) and use `PrototypeStoryLink` to link to the route.

## Development

Use Node 24 for Prototype checks (the current jsdom/Undici test dependencies fail to load on Node 22.22.3). The separate Next.js app retains its own Node requirements. Install dependencies from the repository root with `pnpm install`.

```sh
pnpm --filter prototype dev
pnpm --filter prototype test
pnpm --filter prototype typecheck
pnpm --filter prototype build:preview
pnpm --filter prototype test:e2e
```

For the Quran reader, copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Both are public browser configuration; never use a secret or service-role key. Vitest uses `.env.test` and MSW responses.

`src/app/supabase-config.ts` reads those two values for Quran content and search.

Grammar in #19 uses the recorded published website/application-use grant.
`build` and the Pages build enforce its publication record.
`build:preview` is for local verification. Both builds create frontend assets and source notices.
Grammar and dictionary data are packaged separately for the backend. See the source
[provenance and publication record](../../supabase/functions/quran-reader/assets/data/quran/README.md).

Lane imports require Python 3. Browser checks also require Deno 2.9.6, already used by the backend checks.
Playwright starts the local Quran function on port 8000. Its [provider fixture](tests/infrastructure/serve-reader.mjs)
uses test credentials and the pinned word snapshot for chapters 1 and 2. Verse pages remain browser fixtures.
Word requests go through the local occurrence handler, preview morphology and bundled dictionaries.

Run app commands with `pnpm --filter prototype`. Published paths use `/personal-tools/`. The account session and deletion callback identifiers must match the hosted authentication service.

## Privacy Policy and Terms of Use

Prototype’s public policy pages live at `/privacy/` and `/terms/` under the
configured Pages prefix. On `main`, the Pages build reads the
`PROTOTYPE_POLICY_EFFECTIVE_DATE` GitHub variable (`YYYY-MM-DD`) and the
`PROTOTYPE_POLICY_CONTACT` GitHub secret (a JSON object with `operator`, `email`
and `address` strings). The secret keeps these values out of Git history and
build logs. The approved values become public text in the built pages. A build
with an effective date and invalid contact configuration fails. Builds without
an effective date omit the policy links and pages. GitHub Actions falls back
to the existing `PLAYGROUND_POLICY_EFFECTIVE_DATE` and
`PLAYGROUND_POLICY_CONTACT` settings. Remove those fallbacks after the new
settings are configured and a Pages release verifies both policy pages.

For local verification, use synthetic contact details in
`PROTOTYPE_POLICY_CONTACT` and set `VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE`
before building and running the Pages browser checks. Keep real contact
details out of local test fixtures and tracked files.

## Quran.com source

The published Quran.com edition serves all 604 pages.
On 11 December 2026, Playwright opened page 302 directly, selected word
`18:75:1`, then navigated to page 604 and verified it after a reload.
[Read the Quran.com edition](https://usmaanalii.github.io/personal-tools/mushaf/?source=quran-com)
· [Pages verification](https://github.com/usmaanalii/personal-tools/actions/runs/48741163777/job/149836214614)
· [Backend verification](../../supabase/functions/README.md#qurancom-mushaf-full-edition)

The local Quran.com preview shows page 1 of Quran
Foundation's QCF V2 Mushaf 1 (1441H reference). Select a word by touch, mouse
or keyboard to highlight it and see its Arabic and one-based Quran reference.
Closing details returns focus to the word. The reader reserves the page area
while the JSON and matching font load. If either asset fails validation, retry
from the page. This local preview has no page picker.

Build a local preview using Node 24. With the existing macOS Keychain setup
for the production Quran Foundation credentials, run these commands from the
repository root.

```sh
pnpm --filter prototype build:preview
QF_PRODUCTION_CLIENT_ID="$(security find-generic-password -s QF_PRODUCTION_CLIENT_ID -w)" \
QF_PRODUCTION_CLIENT_SECRET="$(security find-generic-password -s QF_PRODUCTION_CLIENT_SECRET -w)" \
python3 apps/prototype/scripts/quran-com-mushaf/preview.py
```

Open `http://127.0.0.1:5186/personal-tools/mushaf/?source=quran-com` to read the preview.
The Python server listens only on loopback. It uses the authorised
`content.quran.read` scope, holds the page and WOFF2 in memory, and supplies
them at `page-1.json` and `page-1.woff2` under `mushaf/`. Restart the
server to acquire fresh source assets. Supply credentials only to the preview
process.

The app groups the provider's word records by physical line and verifies the
layout, QCF glyph sequence and page font. The opening-page text uses the
proportions of the 1441H reference. Prototype uses its own heading typography
and page styling, and the QCF font has different marker ornamentation from
the printed page. [Source audit](https://github.com/usmaanalii/personal-tools/issues/115#issuecomment-7493757217)
· [1441H reference](https://tawheedtech.com/quran-downloads/files/previews/madinah-hafs-1441/juz-01.webp)

Vitest uses a fixture to cover word mapping, selection, malformed data and
retry. Use the local preview to check the real data and font. Hosting
real provider data requires an authorised Content Sync delivery and refresh
path under the [Quran Foundation developer terms](https://api-docs.quran.foundation/legal/developer-terms/).

For a hosted preview, set `VITE_QURAN_COM_MUSHAF_HOSTED_URL` to the deployed
`/functions/v1/quran-com-mushaf/pages/1` URL. The URL is public configuration. The
reader loads numbered pages from that Edge Function and verifies the font
downloaded from Quran Foundation's CDN. Keep the default Pages build in use
until [the public checkpoint](https://github.com/usmaanalii/personal-tools/issues/115#page-1-public-checkpoint-approved-2026-12-07)
passes. See the [backend setup](../../supabase/functions/README.md#qurancom-mushaf-page-1-refresh).

After verifying the published policy pages and the checkpoint, set the
`QURAN_COM_MUSHAF_HOSTED_URL` GitHub variable to the approved production
endpoint. The workflow uses that variable to include and verify the reader.
Leave it unset for policy-only publication. If Pages is already serving the
current commit, publish the configuration change from a new `main` revision.
GitHub Pages can report success while continuing to serve the earlier artifact
when two releases use the same commit. Verify the live route after publishing.
[GitHub Pages deployment version issue](https://github.com/actions/deploy-pages/issues/383)

For the full edition, set the hosted URL to `/functions/v1/quran-com-mushaf/pages/1`
after the backend has published all 604 pages. The reader then supports previous
and next controls, a page number field, and direct links such as `?page=302`.
It loads the requested page and the matching font and checks the font's SHA-256
before showing the words. A failed page or font load offers a retry.
[Full-edition backend setup](../../supabase/functions/README.md#qurancom-mushaf-full-edition)

## Mushaf Reader

The reader opens at `/personal-tools/mushaf/` on the default Vite base. It defaults
to page 1 of the 604-page Tarteel / QUL QCF V2 (1421H print) layout. The source
picker also offers Quran.com. Source and page are shareable URL parameters, such
as `?source=quran-com&page=302`. When the selected source does not cover the
current page, the reader explains the available coverage and returns to page 1. Tap the page background or activate
“Show page controls” to reveal navigation. Swipe right for the next page or left
for the previous page, or use the page number and navigation controls. The address
updates when the page changes. Select a word to see
its QPC Hafs Arabic and its one-based Quran reference. Close the details to
return focus to the selected word, or select the same word again to deselect it.
Both sources use the same centered portrait sheet, margins and row spacing on
ordinary pages. The first two pages retain each edition’s opening proportions and
line placement. Both sources use the same loading placeholders, retry control,
word selection and focus styles. For ordinary pages, the loaded page font is measured once to fit its widest line,
and the size scales with the sheet width.
In portrait, the sheet fits within the visible viewport. In landscape, it grows
with the available width and the reader scrolls vertically through the page.
The source's line breaks and relative word positions remain unchanged.
The reader requests only the chosen page and its font.

The Tailwind classes in `src/features/mushaf/mushaf-page.tsx` size the sheet
and its lines relative to the container. They isolate the direction of each
glyph and display the provider’s glyph string separately from the accessible
word text. The 1441H edition preserves significant whitespace, uses its own
opening-page proportions and offsets, and omits the printed page number on
the first two pages. See the [1441H reference](https://tawheedtech.com/quran-downloads/files/previews/madinah-hafs-1441/juz-01.webp).

- The renderer sets the registered page font and the size measured from the
  widest line at runtime. It supplies line padding and word gap from the same
  inputs used by the fit calculation.
- The shared Arabic presentation module loads Noto Naskh Arabic in the reader
  and its stories. If the font request fails,
  the controls and text still render with the serif fallback.

Use QUL's signed-in download flow to get the
[KFGQPC V2 layout SQLite export](https://qul.tarteel.ai/resources/mushaf-layout/10)
and [QPC V2 word-by-word glyph JSON](https://qul.tarteel.ai/resources/quran-script/61).
Keep the original archives and extracted files in the gitignored
`apps/prototype/data/qul/downloads/` directory. Run the audit from the
repository root with Python 3, substituting the downloaded filenames.

```sh
qul_downloads=apps/prototype/data/qul/downloads
python3 apps/prototype/scripts/qul/audit.py "$qul_downloads/layout.db" "$qul_downloads/glyphs.json" --all
```

The audit reports input SHA-256 checksums, layout metadata and range coverage for
all 604 pages when run with `--all`. It uses the inclusive global IDs in the pinned
[QUL layout exporter](https://github.com/TarteelAI/quranic-universal-library/blob/a72f097f8a788e0c057cdc6769b1a8ece495e7b3/lib/exporter/export_mushaf_layout.rb)
and [glyph exporter](https://github.com/TarteelAI/quranic-universal-library/blob/a72f097f8a788e0c057cdc6769b1a8ece495e7b3/lib/exporter/export_quran_word_script.rb).
Record the acquisition date and exact packages alongside the output.

The 604 prepared page pairs in `public/qul/` are the assets used by the Pages
build. To regenerate them, also download the
[QPC Hafs word-by-word JSON](https://qul.tarteel.ai/resources/quran-script)
and [QPC V2 page-font archive](https://qul.tarteel.ai/resources/font/249).
The supplied `QPC V2 Font.woff2.bz2` is a ZIP archive. Extract the readable
Arabic JSON, then pass the font archive directly to the preparation script.

```sh
qul_downloads=apps/prototype/data/qul/downloads
python3 apps/prototype/scripts/qul/prepare.py \
  "$qul_downloads/qpc-v2-15-lines.db" "$qul_downloads/qpc-v2.json" \
  "$qul_downloads/qpc-hafs-word-by-word.json" "$qul_downloads/QPC V2 Font.woff2.bz2" \
  apps/prototype/public/qul --all
pnpm --filter prototype dev
```

Use `--pages` with selected numbers to regenerate individual page pairs. The
preparation script applies the same layout checks as the audit and stages the
selected pairs before replacing published files. The browser checks the font
checksum from the page JSON and keeps the page hidden until the matching font
loads. Retry refreshes both assets so a stale browser copy can be replaced.
The Arabic chapter-name list is extracted from
[Risan Bagja's quran-json 3.1.2](https://www.npmjs.com/package/quran-json/v/3.1.2)
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

For local performance measurements, build Prototype, then run the benchmark
from its directory with Chromium installed for Playwright. It writes timing
results and local traces to `test-results/mushaf-benchmark/` by default.

```sh
pnpm --filter prototype build
cd apps/prototype
node scripts/qul/benchmark.mjs
```

To use a system Chromium, set `QUL_CHROMIUM_PATH` to its executable.
The Pages workflow checks the deployed-route prefix, real word selection and
refresh on a dense page before and after deployment. The benchmark retains the
five original reference pages for comparisons. [Issue #22](https://github.com/usmaanalii/personal-tools/issues/22)
tracks printed-reference comparisons and device verification.

### Compose a Mushaf page

Import the app-owned renderer directly. In portrait it respects a supplied
available-height limit. In landscape it expands up to 44rem, preserving the
source line layout as it scales. Callers with a fixed-height container must
allow vertical scrolling in landscape.

Pass `onPageChange` to enable horizontal swipe navigation. The callback receives
the requested page; the caller owns navigation state and should provide page
buttons as an alternative to swiping.

```tsx
import { MushafPage } from './features/mushaf/mushaf-page'

export function ReadingPanel() {
  return (
    <div className="mx-auto w-full max-w-96">
      <MushafPage number={3} />
    </div>
  )
}
```

The default source is QUL's 1421H layout. For the independent 1441H Quran
Foundation edition, create one source per delivery configuration and reuse it
across renders. The source resolves the same approved delivery configuration
as the Mushaf Reader.

```tsx
import { useState } from 'react'
import { MushafPage, type WordReference } from './features/mushaf/mushaf-page'
import { createQuranFoundationSource } from './features/mushaf/quran-foundation-source'

const source = createQuranFoundationSource()

export function FoundationReadingPanel() {
  const [words, setWords] = useState<readonly WordReference[]>([])
  return (
    <div className="mx-auto w-full max-w-96">
      <button type="button" onClick={() => setWords([])}>
        Clear highlights
      </button>
      <MushafPage
        number={1}
        source={source}
        highlightedWords={words}
        onWordActivate={({ ref }) =>
          setWords((previous) =>
            previous.includes(ref)
              ? previous.filter((word) => word !== ref)
              : [...previous, ref],
          )
        }
      />
    </div>
  )
}
```

QUL supports pages 1–604. Its `pageCount` and `validPage` exports support page
pickers. Check `source.pageCount` before offering Foundation navigation. The
local preview supports page 1. The hosted
`/pages/1` URL enables pages 1–604. See [Quran.com source](#qurancom-source)
for local assets, authorised hosting and release gates. The same page number
can have different physical line membership, glyphs and dimensions across
editions.

`onWordActivate` receives readable Arabic in `text`, a one-based
`surah:ayah:word` reference in `ref`, the `trigger` button for focus
restoration and `keyboard` for keyboard or assistive activation. Headings,
basmallah and markers have no activation. Omit the callback for read-only
presentation. Set `highlightedWords` from consumer state and clear it with
an empty list. Highlights change colour without refitting lines or reloading
assets. Reset selection when your own navigation changes page or source.
Consumers that navigate between words can use `onWordElement` to track each
mounted word button by reference for focus restoration; unmounting reports
`null` for that reference.

The optional `children` slot layers a background control beneath the lines.
Set `onRetry` to move focus to a stable surrounding control when requested,
as in the Mushaf Reader. Navigation, gestures, viewport constraints and word
details belong to the surrounding prototype.

The default QUL source resolves `qul/` under the Vite app base. Pass
`assetBaseUrl` ending in a slash to use another location for the prepared QUL
JSON/WOFF2 pairs. Relative overrides resolve against the document URL. An
explicit `source` takes precedence over the QUL override.

Both sources reserve the edition's sheet space and show glyphs after verifying
the matching font digest. The renderer shares pending requests for the same
delivery and page. It registers each verified font under an independent family
and releases the registration when the last reader of that font leaves. QUL
keeps up to five reusable pairs when space permits and protects active
readers. Foundation requests the projection with `no-store` on each new visit,
including while another reader remains open. The CDN font follows browser
caching rules and is verified against the current projection's expected digest
on each read. Retry fetches the selected projection and refreshes its font.

**Themes / Components / MushafPage** in Storybook includes
edition page controls, opening pages, embedded readers, highlights, loading,
retry and a generated **Docs** page with the public prop reference. The
**Foundation adapter fixture and QUL** story compares both adapters side by
side at the same page number and uses the controlled highlight API with the
Foundation adapter. It builds synthetic HTTP responses from the permitted QUL
assets and includes no Foundation projection or font files. Use the authorised
delivery path to verify Foundation edition fidelity. Standalone
Storybook serves the prepared pairs under its own `qul/` directory. The combined Pages build shares
Prototype's published pairs with the catalogue.

## Recitation Book

Open `/quran-hifz/` under the configured Prototype base path. Sign in through **Page menu** and choose **New page**. Select QUL 1421H or Quran Foundation 1441H and enter the page number. Check the printed boundaries or edit the first and last aayah in `surah:aayah` form. A passage can cross a page or surah boundary and must include part of the selected page.

**Start today** uses the local date when you press the button. If the reader cannot confirm the save, it locks the submitted range. **Retry save** sends the same passage and date, even after midnight. To change the range, go back to **Today** and start a new entry.

The calendar selects the saved entry. When the same passage appears twice, its start date distinguishes the two rows for screen readers. Open the same account on another device to see the weekly calendar. Select a page to inspect its passage or choose a memorisation date to revisit an earlier week.

Use **Next week** and **Previous week** to follow a passage. Recite daily on days 2–7. Day 8 starts 1–1 with a rest day. The calendar shows each reading and rest day through 1–9, ending on day 76. **Next due** includes today if the reading is still outstanding.

**Recitations** lists every reading due today or overdue, even on a rest day. If you miss Monday, Tuesday shows both readings for the same passage. Completing either one leaves Wednesday’s schedule unchanged.

Enter a mistake count or leave it blank for zero, then choose **Complete**. The calendar returns to the passage and shows the count and local completion date under the original scheduled date. If the save fails, **Retry save** keeps the count you entered. If the first request already succeeded, the ledger shows the count saved by that request.

Apply the Supabase migrations before deploying. The app uses the existing Prototype account configuration. Each learner can read and add only their own passages in `prototype_hifz_pages` and readings in `prototype_hifz_completions`. QUL reads bundled word references. Set `VITE_QURAN_COM_MUSHAF_HOSTED_URL` for Foundation pages beyond page 1. Edited passages use the Quran Reader chapter catalogue to check the aayah numbers.

The database checks each new passage against the selected edition. Foundation saves require the corresponding page in the [published database edition](../../docs/database/README.md#recitation-book). A local page-one preview alone cannot verify a save.

The calendar calls `listPages(account, signal)` for the signed-in learner. The [enrolment client](quran-hifz/enrolment.ts) reads up to 100 passages at a time in a stable order. It checks each `Content-Range` against the first total before showing the book. A missing count, repeated range or changed total prompts a reload. The browser must be able to read that response header. Use `startPage(account, record)` to save a passage.

Guests and Storybook use a sample ledger that resets on reload. Its weekly calendar links to Review marks. Progression shows the start date of every stage, and Mistake history opens practice. [Design History and rendered examples](quran-hifz/design-history/recitation-book-ledger/decision.md)

Run `pnpm --filter @scratch-pages/ui storybook` and open **Prototypes → Recitation Book** for the six screen examples and the empty, saving, failed save and completed states. Run `pnpm --filter prototype test quran-hifz` for interaction tests. The built Pages artifact can be checked with `pnpm test:pages quran-hifz.e2e.ts`.

## Study Library

In the signed-in Mushaf view, turn on **Log mistakes** to [record a recitation mistake and revisit the word](study-library/README.md#recitation-mistakes). History stays in this browser for the current account.

From the QUL Mushaf Reader, open the page controls and choose **Study this page**. Select a word and choose whether the question is about that word or the whole aayah. **Page notes** lists the private questions linked to the current page. Open **Library** to save an unlinked question or filter saved questions.

Sign in with the shared Prototype account to save questions. You can add an answer and one described PNG, JPEG or WebP image up to 256 KiB. A question without an answer shows **Unanswered**. The original question and passage stay attached when you set a display title, favourite it, or add topics and a personal note. **Undo removal** is available in the current view after removal.

If another device changes an answer while you edit it, the editor keeps your draft and blocks the save. Copy your changes, choose **Cancel edit**, then reopen the editor to compare them with the latest answer.

When you replace an image in an import preview, the previous attachment is removed. If the new file is invalid, choose another image or save the description alone.

Open **Recall** for a short practice session, or choose **Practise this answer** on a saved question. Linked answers use their original Mushaf page. If the browser cannot load review dates, you can still start a manual session. [Recall and session recovery](study-library/README.md#practise-recall)

Open a saved question to [build a memorisation map or practise a transition](study-library/README.md#memorisation-maps-and-transitions). Maps and transition results stay in this browser for the signed-in account.

Use the usual public `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` settings and apply the Study Library database migration before building or deploying the frontend. Serve the built `study-library/index.html` at the same base path as the other Prototype routes. Use `pnpm --filter prototype test study-library` for the page tests and `supabase test db supabase/tests/database/study-library` for the local database policies. [Private data API](study-library/README.md)

## Adding a prototype route

Use [Qur’an data coverage](quran-data-coverage/) as the pattern. Create a
`<route>/index.html` beside the page component and its Vitest tests. Keep any
route-specific hooks, data adapters and fixtures in that folder as needed.
The HTML entry loads `/src/main.tsx`. Register it in
`vite.config.ts` and add the route folder to the UI test and TypeScript
includes. Add the lazy page import and route to `src/app/app.tsx` and the
navigation link to `src/app/prototype-home.tsx`. Include the route folder as a
Tailwind source in `src/app/styles.css`. When moving an existing route, compare
the generated app CSS with the baseline build. Direct loading and refresh can
pass even when Tailwind omits styles used by the moved page.

If a catalogue check fails after moving an existing route, rerun the failing
check against the pre-move revision using the same build mode and browser
environment. Compare the affected Storybook entry IDs and CSS hashes to see
what changed.

Vite emits the entry at `dist/<route>/index.html`. Verify a direct visit and
refresh under `/personal-tools/<route>/` against the built Pages artifact.
Keep the renderer and its shared data and font handling in
`src/features/mushaf/`.

## Quran reader sign-in

Reading is available to guests. Open **Sign in** to use Google or request a sign-in link by email. The browser restores a valid session on reload. Bookmarks belong to the current reading visit. The Quran Edge Function accepts anonymous requests and receives no reader session token.

Open **Menu** beside the page title or controls for **Home** and **Sign in** or **Profile**. Narrow screens show a hamburger button named **Page menu**. Phones open a bottom sheet and wide screens open a popover. Choose **Close** or press Escape to return focus to the button. Account pages offer Home only. In the Mushaf Reader, use **Show page controls**. In Quran Vocabulary, use **Show controls**. Storybook runs separately. [Mushaf design references](../../docs/design/mushaf-controls/README.md)

Profile shows the current identity, sign-out and account deletion when enabled. A guest who opens Profile can sign in and return there. The return link on Profile opens the page that led there.

The framework-neutral contract lives in `@scratch-pages/auth`. Prototype loads the Supabase Auth adapter on pages with account controls. The configured Vite base and Quran reader path determine the provider return URL. The Quran reader entry point removes auth parameters before loading the adapter, which owns PKCE, browser storage and token refresh. The shared session exposes only the account ID and display label. Browser storage is readable by scripts on the same origin, including other GitHub Pages projects there. Use a trusted origin for hosted testing and deployment.

Set up the Google OAuth web client with the Supabase provider callback URI shown in the dashboard. On the hosted project this URI ends in `/auth/v1/callback`. Store the Google client secret in the provider settings. Allow the application's exact return URL separately in Supabase Auth URL Configuration. For Pages, use `https://usmaanalii.github.io/personal-tools/quran/` with the trailing slash. [Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls)

Vite defaults to port 5173 and the `/personal-tools/` base, so its default reader return on localhost is `http://localhost:5173/personal-tools/quran/`. For a controlled check with the root-base redirect `http://localhost:5173/quran/`, run `VITE_BASE_PATH=/ pnpm --filter prototype dev --host localhost --port 5173 --strictPort` and open that exact URL. The hosted Quran API may reject local origins. The account controls remain available when chapter loading fails.

Use test accounts on an approved origin to exercise Google sign-in, consent cancellation, reload, expiry, sign-out and a second account. Disable browser recordings for these checks. Verify guest reading on the deployed build.

Vitest checks the adapter with MSW, including cleanup of denied and ambiguous return URLs. The focused Playwright journeys use built static pages and fixture provider responses to check the return path and session restoration. Hosted Google and email checks exercise the real provider separately.

The sign-in control uses Google's approved button artwork. [Google branding guidelines](https://developers.google.com/identity/branding-guidelines)

### Email sign-in links

Opening the email form focuses the address field. If you move to another control while the request is pending, the form leaves focus there when the request finishes.

Enable Email and magic-link sign-in in Supabase. Enable email sign-ups for first-time users. Keep the `ConfirmationURL` variable in both the Magic Link and Confirm Signup templates so the link returns a PKCE code to the exact reader URL listed above. Open the link in the browser and device that requested it. Later sign-in requests can replace the proof key for an earlier link. [Supabase email sign-in](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [Supabase PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow)

Supabase's built-in mail service sends to authorised project team addresses and limits the project to two emails per hour. Configure a verified sender and custom SMTP for public delivery. Disable SMTP link tracking and check delivery limits in the Supabase dashboard. The default resend interval is 60 seconds. [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)

On the deployed reader, request a link for a controlled test address. Open it in the requesting browser, confirm the return to `/personal-tools/quran/`, reload and sign out. Check that an expired or reused link offers a fresh request and that a separate browser cannot use the original proof key. Check both sign-in orders using a verified email shared with Google, then repeat with a different address. Supabase can associate verified identities with the same user ID. The reader uses that ID for account identity. [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking)

### Account deletion

The Pages workflow enables deletion for production builds on `main` and checks the hosted Edge Function before publishing. For a controlled local build, set `VITE_ACCOUNT_DELETION_ENABLED=true` and use a test Supabase project with the account-deletion migrations and Edge Function installed. Set `ACCOUNT_DELETION_PLAYGROUND_CALLBACK` in the Edge Function environment to the exact reader URL for that build, including the trailing slash. Configure the exact reader path and deletion-intent query pattern in Supabase Auth and use a controlled mailbox. [Backend redirect configuration](../../supabase/functions/README.md#account-deletion) The reader calls `/functions/v1/account-deletion/v1/intents` and its verify, cancel and confirm operations with the current session and public key. The service role key belongs in the function environment.

In the reader, sign in and choose **Delete account**. Send a verification link and open it in the browser that sent it. The link opens the final confirmation. Cancelling invalidates the request. A successful deletion ends the browser session and returns you to guest reading. A pending deletion is shown as pending while the server outcome is unresolved.

If the link is invalid or expired, request a new one from your account. If the original session has ended, sign in and request a new link. If verification is unavailable or you’ve made too many attempts, wait before requesting another link. Only a verified response for the current account opens confirmation.

The reader auth browser tests check the callback at the static Pages path, keyboard focus and dialog fit with HTTP fixtures. For a live check, use disposable accounts and an isolated Supabase project with mail delivery. Verify cancellation, a successful deletion and rejection of the deleted account's old session. Record hosted deletion results in [#113](https://github.com/usmaanalii/personal-tools/issues/113).

## Quran API setup

Use the [Reader client](src/features/quran/reader-client.ts) for public content.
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

For a signed-in account, the [Learning client](quran-vocabulary/learning-client.ts)
works independently or alongside Reader. Bind the token callback to that account
and cancel outstanding reads when the account changes.

```ts
import { createLearningClient } from '@prototype/quran-vocabulary/learning-client'

const learning = createLearningClient(config, () => getAccessToken(accountId))
const statuses = await learning.getPageStatus(['2:1:1', '2:2:1'], signal)
const library = await learning.getLibraryPage({ limit: 20 }, signal)
```

Status reads split large pages into batches and preserve occurrence order.
Missing results count as unresolved. A failed batch rejects the whole read.
Pass the library's non-null `nextCursor` as `cursor` with the same filters to
continue. Handle `VocabularySessionExpiredError` by offering sign-in again.

Inside Prototype, the [configured Reader helpers](src/features/quran/quran-api.ts)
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

The browser uses `/functions/v1/quran-reader/v3` on `VITE_SUPABASE_URL`. It loads the `/chapters` catalogue and reads up to 20 verses per page from `/chapters/{chapter}/verses`. The reader requests words, grammar and dictionary availability with `include=words,grammar,lane,mufradat`. Opening a saved verse restores its page. Translation text and attribution come from the verse page response.

The reader and vocabulary Find screen use `/search`. Search addresses retain the query and opaque continuation. Retrying an expired continuation starts the search from the first results page. The vocabulary library requests grammar from the canonical word occurrence route.

The reader shows three circles under each selectable Arabic word. Their order is always Corpus, Lane and Mufradāt from left to right. A filled circle indicates Corpus analysis (including grammar-only analysis) or one or more indexed dictionary matches. A hollow circle can mean a missing match, unknown coverage or a temporary source failure. When the verse response omits availability, the circles are hollow and the word’s accessible description says availability was not reported. Otherwise, the description gives the status for each source.

The indicators use the optional [word source availability](../../supabase/functions/quran-reader/README.md#word-source-availability-46) that comes with the verse page. An indexed match indicates possible content. The word dialog opens with the existing grammar. Opening either dictionary tab requests the first Lane and Mufradāt results together for that occurrence. Switching tabs reuses the response.

**Load more** follows the selected dictionary’s cursor, then advances to its next lookup. A retry requests only that dictionary. If a cursor expires, the reader replaces that dictionary’s results from its first page. Prototypes that already have an exact root or lemma can still use the standalone dictionary routes.

See the [design record](src/app/design-history/reader-interactions/decision.md) for the source indicators and the alternatives considered.

## Qur’an data coverage

Open `/quran-data-coverage/` under the Prototype base path. The lookup uses the v3 `/coverage` route. The overview compares pinned Corpus positions, direct dictionary roots, and historical Quran Foundation joins. Coverage counts reproduce with `python3 supabase/functions/quran-reader/assets/scripts/quran-data/coverage-summary.py apps/prototype/quran-data-coverage/quran-coverage-counts.json`. Only the aggregate and source notices enter the browser build.

Word form lookup uses NFC, removes tatweel and Arabic marks U+064B–U+0652, and collapses whitespace. It preserves hamza, weak letters, alif wasla, and the source spelling in results. Root lookup uses NFC and exact root spelling. Dictionary selection uses the exact imported lemma and root, with an explicit lemma override taking precedence even when empty.

**Load more occurrences** continues the submitted word lookup, even if you edit the form. If the next page fails, repeats a position or conflicts with the reported total, the earlier positions stay visible. Retry the same page or use **Restart lookup** to fetch the first page again. Submitting the form starts a new lookup.

For local lookup, run `pnpm --filter edge-functions coverage:data` from the workspace root. Generate Lane and Mufradāt indexes with `pnpm --filter edge-functions lane:data` and `pnpm --filter edge-functions mufradat:data`. Start the local Quran function with permission to read those generated assets. Point `VITE_SUPABASE_URL` at the local function gateway and allow the browser origin through `QF_ALLOWED_ORIGINS`. The lookup uses pinned data and requires no Foundation credentials.

The lookup is for noncommercial use. See the source notices on the page and the [lookup publication record](../../supabase/functions/quran-reader/README.md#data-coverage-lookup-68) for the response fields, source terms and release checks.

The reader uses the Quran Foundation environment selected by the Supabase `quran-reader` function. Store both credential pairs in Supabase Edge Function secrets. Pre-live includes Al-Fatihah and Al-Baqarah. Once Quran Foundation approves production Content API access, change `QF_ENV` and redeploy `quran-reader`. The browser uses the same URL in both environments. Follow the [setup, switch and rollback instructions](../../supabase/functions/quran-reader/README.md#production-access).

The Pages workflow verifies `quran-reader` before publishing the frontend from `main`. After publication, verify the reader and a word lookup against the deployed `quran-reader/v3` URL. For local function development, copy `supabase/functions/.env.example` to the gitignored `.env`, populate the credentials, and configure the frontend public Supabase values for your local project. Explicitly configure `QF_ALLOWED_ORIGINS` for local browser origins. The hosted default only permits `https://usmaanalii.github.io`.

See the [Quran function README](../../supabase/functions/quran-reader/README.md) for the API contract, security controls, limitations, and deployment verification. Without configuration or during upstream failures, the reader shows a retryable error; it never substitutes sample verses. The translation is rendered as plain text with attribution; formatting and footnote markers are removed. Quranic text opts out of browser translation. Audio controls are disabled until playback is implemented, and the chapter shortcut does not claim saved reading progress.

## Word meanings (#18)

When the backend supplies validated word data, tap an Arabic word (or activate it
with Enter/Space) to highlight it and open its English gloss, available
transliteration and verse reference. The owned shared Dialog fills the available mobile
viewport and stays centred on desktop. A compact word summary remains above
Grammar, Dictionary and Mufradāt tabs. The active panel scrolls independently
of the word summary and controls. Previous and Next continue into adjacent āyāt
within the same surah. When the next occurrence is on another page, the reader
keeps the current page and word visible while it loads. The page and word update
together, with the same tab open. If loading fails, Retry attempts the same
move. If an āyah has no validated word data, the dialog explains the gap and
keeps the current word selected. Close or Escape returns focus to that word
or to the chapter heading if its button is gone. Verse-end markers remain
non-interactive.

Words come with the verse page, so opening details needs no extra request.
Occurrence identities use chapter, verse and provider position. Missing or
invalid word records retain whole-verse Arabic; missing annotations have explicit
unavailable labels. Word text is rendered inertly. The English word data is
credited to Quran Foundation separately from the selected whole-verse translator;
no authorship by that translator is implied. Grammar and dictionary behaviour are documented separately below.
See the [journey/state inventory](quran/word-meaning-journeys.md).

No new environment variables or backend dependencies are required. The dialog
migration adds the exact `@radix-ui/react-dialog` 1.1.23 runtime dependency to
`@scratch-pages/ui`; see the [#26 verification record](quran/word-dialog-verification.md)
for compatibility, bundle impact and revert details. Backend version 6 was
deployed on 2026-11-01 with the existing server-side credentials. Live checks
verified all 7 Al-Fatihah verses and Al-Baqarah pages 1, 2 and 15, including word
positions, English glosses, transliteration, translation attribution and CORS. Pages publishes the frontend through the approved push;
the deployment smoke checks real word details after publication. An older
backend remains usable but supplies whole-verse reading only. Full-Quran
coverage still needs production access. See the [backend rollout checklist](../../supabase/functions/quran-reader/README.md#word-data-addition-18).

### Word-details ownership (#23)

The reader mounts one `ReaderWordDetails` outside the verse list so changes to
the loaded page preserve the dialog and its active tab. `use-word-selection.ts`
owns occurrence selection, neighbour resolution and cancellation. For a page
crossing it uses the existing `getVerses` contract and resolves a validated
destination before committing the page to `useReader` and selecting the word.
Leaving Read or dismissing the dialog cancels a pending move. `verse-words.tsx`
renders each occurrence button with a stable identity used for selection and
focus return. `word-dialog.tsx` uses the shared `@scratch-pages/ui` dialog
primitive and owns focus return.

Close/Escape returns focus to the latest connected occurrence. When context
invalidation removes the details, focus stays on a surviving focused control;
if focus was lost, the word dialog focuses the current chapter heading, which is outside
the normal Tab order. The fallback runs after old DOM targets have been removed.
The shared primitive traps modal focus and handles Escape; the feature prevents
outside dismissal and returns focus to the most recently selected connected word.
The app composes Tailwind utilities on a single dialog primitive for its centered
desktop surface and full-screen mobile layout, using safe-area padding and
shared theme tokens. Shared Radix Tabs wrappers provide keyboard navigation.
Arrow keys move between tabs; Enter or Space selects the focused tab. Grammar
is selected on opening. Moving between words preserves the active tab;
closing and reopening starts with Grammar.

See the [#23 verification record](quran/word-selection-verification.md)
for checks and evidence limits. The existing Pages workflow publishes the
frontend after an approved push; this refactor adds no deployment steps.

## Word grammar (#19)

Open a word's meaning to read **Grammar** immediately. Grammar arrives with the
existing verse page from Supabase. Selecting Grammar makes no request. Each component shows its prefix, stem or suffix role, part of speech,
available root and lemma, and readable corpus features. Components without a
root have an explicit source-based label. Some words contain multiple stems.
Roots are morphological annotations, not claims about historical etymology or
the intended contextual meaning.

Meanings stay visible when grammar is unavailable. Temporary failures offer
**Retry grammar**, which re-requests the current verse page in place. Loading
keeps keyboard focus on Retry. Successful recovery returns focus to the grammar
analysis if Retry still has focus. Leaving the panel or occurrence cancels a pending retry.
Recovered grammar stays with the current
verse page, so closing the dialog or moving between words preserves it. Recovery
updates only the matching occurrence's grammar and leaves its meaning intact.
The Reader owns the retry request and checks the Word occurrence before
updating the active page. The grammar panel owns cancellation, loading feedback
and focus.
Missing, mismatched or withheld analyses
show **Analysis unavailable**. Older responses without grammar remain readable.

The importer uses the unchanged Quranic Arabic Corpus v0.4 ZIP. It preserves both
original notices in every generated chapter and in `quran-data/NOTICE.txt`.
One **Sources** section below the reader links to the corpus, Tanzil and those
notices. Word grammar panels do not repeat these links. Supabase
reads compressed bundled chapters, verifies checksums and matches exact word
occurrences. A provisional 200 ms budget limits added enrichment work after
verse mapping. It preserves verses and meanings on failure. Synchronous parsing
cannot be pre-empted by a timer; elapsed time is also checked after parsing.
This is not a hosted response-time guarantee. No database or new environment
variable is required. Deploy the compatible backend before publishing the UI.

Generate the data offline with Node 24 and `unzip`:

```sh
pnpm --filter prototype quran:data --notices-only
pnpm --filter prototype quran:data --output /tmp/quran-data
pnpm --filter edge-functions quran:backend
```

`dev` and `build:preview` generate only notices for the browser. Keep full
offline imports outside `public/`. If `public/quran-data/` contains an older
full import, move that directory outside the app before building. The notices
step refuses stale corpus files so Vite cannot copy them into the website.
Backend packaging writes gzip files
under `supabase/functions/quran-reader/data/`. The normal `quran:backend` command blocks
if publication evidence is absent. The checked-in record cites the published
website/application-use grant and its attribution and notice conditions.
Use `--preview` only for local packages. Both packages use the pinned ZIP and
saved Foundation snapshot without fetching upstream data. Generated files are
ignored by Git. Backend `manifest.json` records source versions, checksums,
decoded sizes and preview status. `coverage.json` records
corpus coverage, aligned references and all missing, mismatched or ambiguous
occurrence keys. See [the input contract and known differences](../../supabase/functions/quran-reader/assets/data/quran/README.md).

The source contains 77,429 words and 128,219 segments across 114 chapters. The
saved 2026-11-05 snapshot covers 6,145 Foundation occurrences in chapters 1 and 2.
Of these, 5,250 match and 895 differ. None are missing or ambiguous in that
snapshot. These are measured import results, not full-Quran alignment evidence.
On the backend every lookup also checks the current Foundation occurrence and
Arabic text. Only NFC normalization and removal of presentation tatweel are
allowed. Diacritic, pause-mark and spelling differences remain unavailable;
there are no fuzzy matches or automatic mapping exceptions.

Importer and validation tests use real v0.4 examples. Reader integration tests
cover tab selection, retry, unavailable/rootless data and rapid selection through
MSW. Backend tests own compressed-file validation and occurrence matching.
Browser dialog checks verify tab keyboard navigation, native focus, axe and
narrow-width fit. Deployment smoke follows the notices link under
`/personal-tools/`. These fixture-backed
browser checks do not prove live full-Quran connectivity or physical-device
screen-reader behaviour.

## Linting

Run `pnpm lint` from the repository root for shared Biome recommended lint rules across all apps. `pnpm lint:fix` applies safe fixes without formatting. Existing CSS cascade and user-triggered search autofocus exceptions have inline explanations.

## Tests

UI test descriptions use the visible interaction and outcome: **shows** for displayed results, **opens** for navigation, and **marks** for pressed bookmark states.

Vitest with React Testing Library in jsdom covers component routing, chapter catalogue loading and retry, request errors, chapter search and navigation, bookmark state, pagination, loading recovery, and safe translation text. Backend API-contract tests belong to the independent `edge-functions` workspace in `supabase/functions/<function>/tests/`. Run `pnpm test:functions` from the repository root. They exercise real handlers against mocked upstream token/content endpoints, including token reuse, expiry, bounded retry, input restrictions, request budgets, and timeouts. These checks do not verify hosted credentials. The UI suite does not prove browser layout or deployed routing.

Vitest search tests render the panel and reader against MSW responses to exercise loading, cancellation, pagination, retry and result navigation. Playwright checks focus, scroll and narrow layouts against the built reader. The service calls the Quran function when browser configuration is present. With no browser configuration, it reports search as unavailable. Direct references use the existing Content API. In pre-live, the function returns only results from the two readable chapters. An empty results page can still offer a next page.

Keep detailed page behavior in Vitest with real application components and HTTP-level MSW responses. Add Playwright coverage only for a distinct served-app or browser risk.

When a page suite needs a split, name each file `<page>.<domain>.test.tsx` and keep it beside the original suite. Vitest's UI project discovers the `.test.tsx` suffix.

`test:e2e` builds preview assets and serves only those static files at `http://127.0.0.1:5173/personal-tools/`, without an SPA fallback. Playwright owns the server and refuses to reuse that port. Desktop and mobile Chromium checks cover:

- `tests/prototypes/quran/reader.e2e.ts` checks homepage keyboard entry, axe, overflow, reader refresh, and Back and Forward across the static pages.
- `tests/prototypes/quran/reader-auth.e2e.ts` checks the static Pages callback and S256 verifier for Google and email sign-in using HTTP fixtures. It also checks session restoration after Google sign-in. The reader auth Vitest suites cover UI recovery and SDK logout and expiry. Follow the hosted checks above for real provider verification.
- `tests/prototypes/quran/loading-layout.e2e.ts` checks reduced motion and the position of the verse region as scripture loads.
- `tests/prototypes/quran/mobile-reading-space.e2e.ts` checks visible scripture at 320×568, document scrolling, scroll restoration at narrow and desktop widths, saved-verse focus and the start of the next word's analysis. Physical software keyboard and safe-area behaviour require device testing.
- `tests/prototypes/quran/dictionary-browser.e2e.ts`: scrolling an entry returned by the actual local Deno dictionary while the selected word and verse context remain visible, then returning focus on close. Query mapping and source URL details are covered by Vitest.

If Deno is unavailable, build the preview assets with the environment values from `playwright.config.ts`. Run only `word-dialog-browser.e2e.ts` with a temporary Playwright config that starts `node tests/infrastructure/serve-dist.mjs`. Keep the usual base URL and browser profiles. This verifies dialog continuity, focus and viewport fit with fixture responses. The dictionary journey still requires Deno.

The suite includes navigation journeys and focused browser checks for loading layout and word dialogs. The word-study Vitest specs cover real page composition, word content, Arabic language metadata, attribution and navigation with HTTP fixtures. `quran-reader.verse-content.test.tsx` checks that opening another chapter cancels a pending verse request. `word-dialog-browser.e2e.ts` checks that the same dialog stays open across a page change and that Escape returns focus to the destination word. It also checks focus containment, accessible naming with axe, and stable dialog bounds across grammar retries. Its long-content case checks viewport fit and keeps sources, word context and navigation in view after scrolling, then uses the word controls and closes the dialog in landscape. `reader-presentation.e2e.ts` checks selected-button hover contrast on desktop. Typography and precise positioning are reviewed visually. The shared word factory validates fixtures with the production schema; fixtures reject unsupported chapter/page requests, and pagination uses Al-Baqarah rather than inventing a second page for seven-verse Al-Fatihah.

The static-server fallback/404 contract runs once in Vitest's Node infrastructure project, not in a browser matrix. Word-data mapping and failure recovery are covered independently in backend-owned tests. Vitest/jsdom verifies real composition and word behavior; it does not prove browser focus containment or rendered geometry. The focused browser checks use fixture content and do not prove live backend connectivity, physical safe areas or browser zoom. See the historical [#23 verification record](quran/word-selection-verification.md) and [#26 dialog record](quran/word-dialog-verification.md) for their original evidence and limits.

`pnpm build:pages && pnpm test:pages` verifies catalogue navigation and refresh, then each static page's direct loading and refresh in the combined publication artifact. It samples catalogue navigation without enumerating every visual variant. Vitest verifies each real lazy route's loading heading, status, home destination and replacement by tool content. Browser checks cover keyboard navigation, responsive fit and static route loading under `/personal-tools/`; they do not prove live backend connectivity or screen-reader announcements.

For a local fixture-backed Pages run, set `VITE_SUPABASE_URL=https://prototype.example`
and `VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_fixture` for the build.
The browser tests intercept Quran reader and coverage requests at that URL.

Find Pages browser artifacts in `pages-test-results/` and deployment smoke artifacts in `smoke-test-results/`, relative to the Prototype app. Each browser suite clears its own output directory when it starts.

The reader page, private components, hooks, stories, fixtures and page integration tests live beside `quran/index.html`. The Data Coverage route shares the Quran client under `src/features/quran/`.

`use-reader-bookmarks.ts` owns the saved chapter and verse lists for the reader session. `use-reader.ts` owns verse loading and the reading position. The reader page handles focus and scroll when opening a saved verse.

Tests follow the same ownership as source code:

```text
src/app/app.test.tsx                         # shared homepage/routing
quran/*.test.tsx                             # reader page integration
src/features/quran/*.test.ts                 # shared Quran client contract
quran-data-coverage/*.test.tsx               # data coverage preview integration
tests/prototypes/quran/                      # reader E2E, deployment smoke and content fixture
tests/infrastructure/                       # static server, launcher and HTTP integration check
../../supabase/functions/<function>/tests/  # backend-owned API contracts
```

Quran content is supplied at the HTTP boundary solely to make these static-site/layout checks independent of hosted services. They prove production assets, the deployment prefix, navigation and layout; they do not prove the Edge Function or Quran Foundation connectivity. The build uses explicit test-only public configuration; it must not be published as the deployed build.

## Deployment smoke

Run against an existing deployed website, including its base prefix and trailing slash. The Quran smoke also opens a real word's English meaning and transliteration after refresh:

```sh
PLAYWRIGHT_BASE_URL=https://usmaanalii.github.io/personal-tools/ pnpm --filter prototype test:smoke
```

The `*-deployment.e2e.ts` files alongside each prototype’s E2E tests open the actual deployed Quran reader, check the live chapter catalogue and confirm content and translation load after refresh. They run on desktop and mobile Chromium without replacing HTML, assets or backend responses. They do not build or deploy anything, and do not repeat detailed pagination/bookmark behavior. Loopback HTTP URLs are accepted for testing an already-served production build configured against real services. The Playwright workflow accepts the same root URL through its optional manual `deployment_url` input.

## Deployment

The Pages workflow uses Node 24 for Prototype tests and builds. GitHub Actions builds and deploys this app together with the shared UI Storybook in one GitHub Pages artifact. From the repository root, use `pnpm build:pages` followed by `pnpm test:pages` to verify that complete artifact; `pnpm build` remains the standalone Prototype build. See [Storybook publishing and recovery](../../packages/ui/README.md#publishing-and-verification). The default base is `/personal-tools/`; use `VITE_BASE_PATH=/` for hosting at a domain root. Each route has an HTML entry point configured in `vite.config.ts`.

See the [root README](../../README.md) for live links, repository variables, and GitHub Pages setup.

## API contracts

Public schemas and inferred types live in [`@scratch-pages/api-contracts`](../../packages/api-contracts/README.md). The Quran fetch adapter validates [Reader v3 responses](../../supabase/functions/quran-reader/README.md#quran-reader-v3) and renders the backend's attributed translation text. The Pages workflow verifies backend changes before publishing the frontend.

## Lane dictionary (#20)

Open word details and select the **Dictionary** tab. The browser sends available,
verified grammar stem roots and lemmas to `quran-reader`.
Matching and entry files remain backend-owned. No dictionary request is made
until that tab opens, and no additional Quran Foundation call is required.

Entries show their own headword. **Read full entry** expands long content inside
the active tab's scrolling area. The compact header retains the selected word
while reading on narrow and landscape screens. Entry IDs, filenames, pinned XML
links, dictionary notes and licence credits follow the entries. English word
attribution also follows the active panel's reading content. Required Corpus
and Tanzil links remain in the page's Sources section.
Arabic, forms, sense divisions and available page markers remain distinct from
the contextual word gloss. Text is rendered inertly.

The #45 reader labels backend-selected entries **Lemma match** or **Related to root**,
with the Arabic lookup key beside each original headword. A lemma match selects a
headword; root-related entries can discuss other words and senses. Neither selects
the meaning in this verse. Responses without provenance show **Match basis unavailable**.
No verified dictionary match and unavailable morphology have separate announcements.
Request and individual entry failures offer **Retry dictionary** while keeping
meaning and successful entries visible. Lane and Mufradāt cancel pending
requests when their tab closes or the selected occurrence or grammar changes.
Each source keeps its own result cache, attribution and retry rules. Cached
results remain available when the dialog reopens or the reader turns a page.
Leaving the Read destination clears the local caches.

The #44 import expands the original eight-entry baseline to source-derived root
groups and exact rootless lemmas. The reader follows bounded continuation pages
to display every result, including groups larger than 12. This remains incomplete
dictionary coverage. See [sources, mappings,
licence, import commands and journey states](../../supabase/functions/quran-reader/assets/data/lane/README.md).

No new frontend environment variables are required. Generate backend files with
`pnpm --filter edge-functions lane:data`, then deploy and verify the complete Quran
function before publishing this frontend. Backend version 9 was deployed and verified
on 2026-11-06 from `af358a5`; the Pages workflow publishes the frontend separately.
Backend version 12 adds the #45 provenance field to the expanded dictionary route.
Live API checks verified lemma and root matches before frontend publication.

### Original Arabic Mufradāt (#21)

The Mufradāt tab loads al-Rāghib’s original Arabic explanation for reviewed
root/lemma matches through the existing Supabase Quran function.
Entries expand inside the word sheet while its selected-word context stays visible.
Missing matches, ambiguous mappings and retryable failures have separate states.
Meaning, grammar and Lane remain independently usable.

The #44 mapping set contains 246 inspected entries, 238 root keys and eight
lemma keys, preserving all four original entries. It uses OpenITI’s cleaned `JK001150-ara1` version with exact
source ranges, page markers, checksum and attribution.
The Arabic data and mapping adaptation use CC BY-NC-SA 4.0, including its
non-commercial and ShareAlike conditions. No English translation is included.
See [edition comparison, review limits, imports and coverage](../../supabase/functions/quran-reader/assets/data/mufradat/README.md).

Run `pnpm --filter edge-functions mufradat:data` before bundling the Quran function.
Frontend development/builds generate attribution notices only.
The API delivery supersedes #21’s original static entry-asset proposal.
It uses existing browser configuration and works independently of the Pages prefix.
Backend version 10 includes the four entries. Publish the frontend through Pages
after verifying the backend, then run the deployment smoke against the published site.
Expanded backend version 11 is deployed and verified for #44.
The Pages workflow publishes the #44 reader after the approved push.

## Default-guide adoption (#28)

Home, route-loading shells and the Quran interface use the shared default guide. Verse toolbar and word-dialog actions use the owned Button, including its 44px action size and focus treatment. Latin translations use the shared 16px body font. Quran text retains Noto Naskh Arabic, shaping and its existing line layout. `VerseView` owns app-local verse presentation. The reading module owns chapter requests, bookmarks and pagination; the word-dialog module owns focus restoration.

Storybook shows that same verse view stacked and with a parallel translation on wider canvases. The examples share data and actions; they introduce no production layout switcher. The catalogue also demonstrates an optional semantic theme without changing the production default. There are no new environment variables or dependencies.

See the [maintained adoption inventory](../../docs/style-guide/adoption.md) for surface/state evidence, justified native content choices and remaining accessibility limits. After `pnpm build:pages`, run `pnpm test:pages` for combined-artifact routing and `pnpm test:catalogue` for browser-only component presentation. The latter checks responsive composition, portal font inheritance, target size and semantic control colours without duplicating feature journeys. Keep Pages checks serial with `test:e2e` because those two use the same local server port and Prototype build output.
