# <img src="../src/app/logos/qul.svg" width="36" height="36" alt="" align="absmiddle"> QUL Explorer

Open [page 19](https://usmaanalii.github.io/personal-tools/qul-resource-browser/?page=19) or run [Prototype](../README.md#development) and choose **Technology investigations → QUL Explorer**. Guests can read the existing Mushaf, word meanings, catalogue descriptions and juz start references. Private data comes from the signed-in account’s Supabase Storage folder or the local development exports.

## Try the mobile reader

Open **Menu → Reading settings**. Choose **Adaptive**, tap **Done** and pinch to resize the text. Tap a word as soon as you lift your fingers. Switch back to **Strict Mushaf** and close the selection. Focus returns to the same word. **Go to → Mushaf edition** changes the QUL source independently of the reading layout.

![QUL page menu with Adaptive selected](screenshots/reading-menu.png)

Tap or click an aayah number to hide both menus. Tap the page background to bring them back. Hold the number for half a second with your finger or mouse to open aayah details. With a keyboard, focus the number and press Enter.

1. Tap the second word on the first line. The [word sheet](screenshots/public-word.png) shows 2:120:2 and “will be pleased”. Close the selection to return focus to the page.
2. Open **All sources** and search for Mukhtasar. The [catalogue](screenshots/public-catalogue.png) shows English and Arabic editions. Follow a title for the resource page or **Catalogue JSON** for its description.
3. Open [Go to](screenshots/public-go.png) and choose Juz 2. Check that page 22 opens. Tap the left arrow for page 23 and the right arrow to return to page 22. With a keyboard, press **←** for the next page and **→** for the previous page. When a word has focus, the arrows move between words.

## Try the private library

1. Sign in with the account that owns the library. Open [Menu](screenshots/library-menu.png) and choose **Home**. Under **Technology investigations**, tap **QUL Explorer**. For this example, open [page 19](https://usmaanalii.github.io/personal-tools/qul-resource-browser/?page=19).
2. On page 19, select the second word and open **Explore → Browse downloads**. Check the installed count. Choose a resource and expand **Original record** for the underlying fields. Some files cover specific passages. Try Mutashabihat at 2:23, Sajda at 7:206 and Similar Ayah at 2:122.
3. Sign out under **Profile**. Reopen the reader and check that the public catalogue remains available and private previews disappear. The hosted library needs an internet connection. Audio and word images can contact external providers.

## Private storage

The application uses the existing Supabase URL, publishable key and account session. The [read policy](../../../supabase/migrations/20261228073157_qul_resource_browser_private_storage.sql) permits reads only under the signed-in user’s UUID in the private `qul-resource-browser-private` bucket. The browser cannot provision libraries. Keep administrative keys out of the browser.

For an authorised import, prepare the local exports below, run `python3 scripts/qul/check_private_library.py` and run `python3 scripts/qul/private_library.py` from the app directory. Use a fresh output directory. Upload the binary parts from `data/qul/downloads/private-v1` to `<account UUID>/v1/` through the Storage API, verify the file checksums and upload `index.bin` last. The reader requests ranges and decompresses individual JSON files. The local packing directory and user identifiers must stay out of Git.

For a refusal or account deletion, remove the index and all packed parts for that account through Storage. A part can contain multiple resources. Remove affected originals and derived records, including study sheets that reference the source. Regenerate from the remaining authorised inputs, verify the new index and confirm the removed content cannot be fetched. Keep correspondence private and track decisions in [#270](https://github.com/usmaanalii/personal-tools/issues/270).

Keep exports, generated chapters and screenshots containing private data out of Git and public builds. Anyone who can reach a static file on a preview server can copy it. Restrict access at the server. Review the licence for each resource before sharing it or using it in another product.

## Local exports

Use the [QUL catalogue](https://qul.tarteel.ai/resources) to download the [sources listed in the adapter](../src/features/qul/catalogue.ts). Put the eight ZIP files named by [the importer](../scripts/qul/explorer.py) directly in `apps/prototype/data/qul/downloads/`. Extract the outer bundle only. From `apps/prototype` run the following.

```sh
python3 scripts/qul/check_explorer.py
python3 scripts/qul/explorer.py
pnpm dev --host 127.0.0.1
```

Keep the dev server private. The importer checks the 27 December 2026 [manifest](https://qul.tarteel.ai/api/catalog/manifest.json) checksums, reads JSON and SQLite and writes per-surah data under the ignored downloads directory. Public builds exclude this directory. Storybook and the public route cannot show these private study records. Review terms and alignment before publishing any data or screenshots.

### Additional browser bundles

Keep the original QUL bundles. Put working copies named `qul-*.zip` and the corresponding `manifest.json` in `data/qul/downloads/library-input/`. Leave the inner ZIPs in their QUL folders. Run `python3 scripts/qul/check_library.py` against the full set, then `python3 scripts/qul/library.py`. This writes the private index, chapter records and page samples to `data/qul/downloads/library/`.

The December snapshot contains 310 resources with files. Arabic Sign Language Font and The Clear Quran have catalogue entries only. The importer verifies archives and chooses one usable format per resource. It prefers WOFF2 where available. An unexpected checksum stops the import.

Two downloads of Tafsir Ibn Uthaymeen matched each other. Their JSON and SQLite text and group references agreed across 6,236 keys. The [importer](../scripts/qul/library.py) pins those copies separately because their checksums differ from the manifest. The IndoPak 15-line Qudratullah image archive also differed. Omit that image ZIP from the working copy and retain the verified SQLite layout. The word-root archive came from the earlier download.

## Reuse

Import [ResourcePreview or Downloads](../src/features/qul/downloads.tsx) in a prototype with the private exports installed. Pass a word reference to `<Downloads reference={reference} />` for the picker or use `<ResourcePreview resource={resource} reference={reference} />` for one installed resource. The latter includes sample navigation for fonts and layouts. For an already loaded record, [ResourceRecord](../src/features/qul/resource-record.tsx) takes the resource, record and aayah key. Pass readable text or a player as children when appropriate.

If an older import shows only Mutashabihat IDs, rerun the library importer. It joins the two files in the archive so each phrase includes counts and word positions. **Original record** shows the joined library entry.

Import [loadLibrary, loadPages and loadRecord](../src/features/qul/library.ts) from the shared feature. Pass an AbortSignal to each request. Pick a resource from the installed list. Call `loadRecord(resource, reference, signal)` with a Mushaf word reference. Use the fourth argument for an edition page or font sample from `loadPages(resource, signal)`. A missing entry returns null. A failed request throws. The browser adapter returns preview content alongside the source record. Keep source text inert when rendering it.

Use [MushafPage](../src/features/mushaf/mushaf-page.tsx) for the matching layout and glyph fonts. Pass its one-based word reference and an AbortSignal to [loadQulPassage](../src/features/qul/passage.ts). A missing local export returns null. Invalid data and failed requests throw. The Vocabulary reader also uses [useWordMeaning](../src/features/qul/use-word-meaning.ts). Import these shared modules directly without depending on the Explorer route.

The catalogue snapshot covers Arabic, English and untagged resources from [QUL](https://qul.tarteel.ai/api/catalog/index.json) on 27 December 2026. Juz starts come from [QUL Juz metadata](https://qul.tarteel.ai/resources/quran-metadata/juz) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), reduced to the first aayah in each juz. The importer resolves grouped tafsir references, normalises spacing in roots and indexes topics by aayah. It suppresses lemma mappings with out-of-range positions and only enables word sync where the timing sequence matches both editions. Position checks do not independently verify linguistic alignment. See the [source requirements](../../../docs/architecture/quran-resource-sources.md).
