# Mushaf Reader

[Run Prototype](../../apps/prototype/README.md#development) and open `mushaf-reader/` to read a printed page. Use [QUL](#prepare-qul-pages) for bundled assets, [Quran.com](#qurancom-source) for the Foundation edition or [MushafPage](#compose-a-mushaf-page) to embed a page in another tool.

## Navigate and select words

The reader starts on page 1 of QUL QCF V1 (1405H) until you [save a different edition in Profile](accounts.md#reading-preference). Share a page with `?page=302`. The recipient sees the page in their own edition. Legacy `source` parameters do not override the account.

Swipe right or press **←** for the next page. Swipe left or press **→** for the previous page. Tap the background or activate **Show page controls** to use the buttons or enter a page number. In the page field, the arrows move the cursor.

Select a word for QPC Hafs Arabic and its one-based reference. Select it again to deselect or close details to restore focus.

Hold an aayah number for half a second to see its surah name and reference. A quick tap or swipe leaves the details closed. With a mouse, click the number. With a keyboard, press Enter on the number and Escape to return to it.

Keep each edition's lines, glyphs and font together. The [renderer](../../apps/prototype/src/features/mushaf/mushaf-page.tsx) measures the widest ordinary line once and scales to the sheet width using the same spacing as the fit calculation. It isolates glyph direction from accessible text. Opening pages retain their own proportions. The 1441H edition preserves significant whitespace and omits the first two printed page numbers. Controls fall back to serif if Noto Naskh Arabic fails.

## Prepare QUL pages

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

### QUL 1405H

With the default setting, open `mushaf-reader/?page=121` or use `createQulSource(undefined, 'qul-1405h')`. Page 121 starts with 5:77, which falls on page 120 in the 1421H edition.

Pair the [V1 layout](https://qul.tarteel.ai/resources/mushaf-layout/kfgqpc-v1-layout-1405h-print) with [V1 glyphs](https://qul.tarteel.ai/resources/quran-script/qpc-v1-glyphs-word-by-word) and [V1 fonts](https://qul.tarteel.ai/resources/font/238). The supplied font archive is a ZIP despite its extension. Pass it directly to the script with the same readable Hafs text used for V2.

```sh
qul_downloads=apps/prototype/data/qul/downloads
python3 apps/prototype/scripts/qul/prepare.py \
  "$qul_downloads/qpc-v1-15-lines.db" "$qul_downloads/qpc-v1-glyph-codes-wbw.json" \
  "$qul_downloads/qpc-hafs-word-by-word.json" "$qul_downloads/QPC V1 Font.woff2.bz2" \
  apps/prototype/public/qul-1405h --all
```

Keep the first non-null word reference from each page in numerical order in `src/features/mushaf/qul-1405h-page-starts.json` under the app directory. Check the [database ranges](../database/README.md) before release.

### Measure performance

For a slow page turn, compare the JSON and WOFF2 requests in the browser's
Network panel. In a Performance recording, the `Mushaf font QulPage19`
measure for QUL page 19 covers checksum verification and font loading after
the font bytes arrive. The browser records it locally on success.

For local performance measurements, build Prototype, then run the benchmark
from its directory with Chromium installed for Playwright. It writes timing
results and local traces to `test-results/mushaf-benchmark/` by default.

```sh
pnpm --filter prototype build
cd apps/prototype
node scripts/qul/benchmark.mjs
```

To use a system Chromium, set `QUL_CHROMIUM_PATH` to its executable.
The benchmark uses the five original reference pages for comparisons. [Issue #22](https://github.com/usmaanalii/personal-tools/issues/22)
tracks printed-reference comparisons and device verification.

## Quran.com source

Save **Quran Foundation 1441H** in Profile and open [Mushaf Reader](https://usmaanalii.github.io/personal-tools/mushaf-reader/). The local QCF V2 preview serves only the opening page.

Build a local preview using Node 24. With the existing macOS Keychain setup
for the production Quran Foundation credentials, run these commands from the
repository root.

```sh
pnpm --filter prototype build:preview
QF_PRODUCTION_CLIENT_ID="$(security find-generic-password -s QF_PRODUCTION_CLIENT_ID -w)" \
QF_PRODUCTION_CLIENT_SECRET="$(security find-generic-password -s QF_PRODUCTION_CLIENT_SECRET -w)" \
python3 apps/prototype/scripts/quran-com-mushaf/preview.py
```

On a local build with sign-in configured, save **Quran Foundation 1441H** in Profile and open `http://127.0.0.1:5186/personal-tools/mushaf-reader/`.
The Python server listens only on loopback. It uses the authorised
`content.quran.read` scope, holds the page and WOFF2 in memory, and supplies
them at `page-1.json` and `page-1.woff2` under `mushaf-reader/`. Restart the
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

## Enable the hosted edition

Check the hosted service from an allowed origin. A successful request from the published reader can still fail on localhost. For a local browser check, use the page fixtures and verify the deployed reader separately. Check 5:77 in Vocabulary to catch links that keep the wrong page number after an account change.

1. Verify the [public policies](accounts.md#privacy-policy-and-terms-of-use), [publication checkpoint](https://github.com/usmaanalii/personal-tools/issues/115#page-1-public-checkpoint-approved-2026-12-07) and [full backend edition](../../supabase/functions/README.md#qurancom-mushaf-full-edition) before enabling hosting.
2. Set `VITE_MUSHAF_READER_HOSTED_URL` locally or the `MUSHAF_READER_HOSTED_URL` GitHub variable for Pages to the approved URL ending in `/functions/v1/mushaf-reader/pages/1`. Leave it unset for policy-only publication. The browser requests the selected page and verifies the CDN font's SHA-256 before displaying it.
3. Publish configuration changes from a new approved `main` revision. [Reusing the same commit can leave the previous site live](https://github.com/actions/deploy-pages/issues/383). Open page 302 directly, select `18:75:1`, navigate to 604 and reload. [Earlier verification](https://github.com/usmaanalii/personal-tools/actions/runs/48741163777/job/149836214614)

## Compose a Mushaf page

Import the app-owned renderer directly. In portrait it respects a supplied
available-height limit. In landscape it expands up to 44rem, preserving the
source line layout as it scales. Callers with a fixed-height container must
allow vertical scrolling in landscape.

Pass `onPageSwipe` to enable horizontal swipes. The callback receives the
requested page or `undefined` at the edge of the edition. Keep page buttons
available as an alternative to swiping.

Call `usePageKeys(page, source.pageCount, changePage)` in the reader that owns
navigation. Left opens the next page and Right opens the previous page.
Vocabulary keeps both keys for word navigation while a printed word has focus.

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

Each surah heading keeps its Arabic text inside an original SVG frame.
The frame inherits the page's ink colour and stays within the printed row.
QUL 1405H uses [Surah name font V1](https://qul.tarteel.ai/resources/font/surah-name-font-v1)
and QUL 1421H uses [V2](https://qul.tarteel.ai/resources/font/surah-name-font-v2).
Both WOFF2 files come unchanged from Tarteel's Quranic Universal Library
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The app serves both locally. Only Quran Foundation 1441H requests
[Foundation's title font](https://verses.quran.foundation/fonts/quran/surah-names/v1/sura_names.woff2).

If the title font is unavailable or the source heading cannot be matched
to a chapter, the reader keeps the Arabic text in Amiri Regular
from `@fontsource/amiri` 6.0.0 ([SIL Open Font License](../../apps/prototype/public/fonts/Amiri-OFL.txt))
or the browser's serif fallback.

The default source is QUL's 1405H layout. For the independent 1441H Quran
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
and basmallah stay static. Omit the callback to keep words static.
Set `highlightedWords` from consumer state and clear it with
an empty list. Highlights change colour without refitting lines or reloading
assets. Reset selection when your own navigation changes page or source.
Consumers that navigate between words can use `onWordElement` to track each
mounted word button by reference for focus restoration; unmounting reports
`null` for that reference.

Aayah numbers open the surah name and reference by default. Supply
`onAyahActivate` to handle the selection yourself, as Quran.com Explorer does.
It receives the `surah:ayah` reference in `ayah`, the marker text in `text`,
the `trigger` button and the `keyboard` flag.

Supply `onAyahTap` to handle a short tap or mouse click separately. With
this option, holding the number for half a second by touch or mouse, or
pressing Enter, opens details or calls `onAyahActivate`.

For a full-page reader with menus, use [ReadingPage](../../apps/prototype/src/features/mushaf/reading-page.tsx)
inside a viewport-height flex column. QUL Explorer and Quran.com Explorer
pass `controlsOpen` and `setControlsOpen` and use the same
state to hide their fixed menus. The wrapper toggles them from the page
background, hides them on a short aayah tap and restores them on word
selection. Set `--reading-sidebar` to the width of a fixed desktop panel
to keep the page clear of it even as the menus toggle. Embedded pages
can keep using `MushafPage` with their own controls.

The optional `children` slot layers a background control beneath the lines.
Set `onRetry` to move focus to a stable surrounding control when requested,
as in the Mushaf Reader. Page navigation, viewport constraints and word
details belong to the surrounding prototype.

The default QUL source resolves `qul-1405h/` under the Vite app base. Pass
`assetBaseUrl` ending in a slash to use another location for the prepared QUL
JSON/WOFF2 pairs. Relative overrides resolve against the document URL. An
explicit `source` takes precedence over the QUL override.

The QUL reader rejects pages without selectable words or with duplicate word
references before caching them. Retrying requests the page again.

Once a swipe-enabled QUL page is visible, the reader loads the previous
and next pages into the same cache. Embedded pages without swipe navigation
and Quran Foundation pages skip this step. If a shared page request takes
10 seconds, the reader cancels it and removes it from the cache. Choose
**Retry** on the affected page to start a fresh request.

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
Storybook serves the prepared pairs under its own `qul-1405h/` directory. The combined Pages build shares
Prototype's published pairs with the catalogue.
