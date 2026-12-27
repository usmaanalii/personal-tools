# Mushaf Explorer

Read a printed page, then trace a selected word to the Quran Foundation API. The catalogue describes requests. It never sends them. **Sources** reads resource names and IDs from a local preview.

## Open a page

1. Open **Mushaf Explorer** from the Prototype directory. For the examples below, use the guest edition, QUL 1405H.
2. Enter `19` in **Page number** and tap **Go**. The first word at the top right is وَلَن. Use the arrows, swipe or open a page directly with `?page=19`.
3. Go to the next page and use browser Back. Page 19 returns. The edition follows **Profile → Reading**.

![Page 19 with page navigation above the printed lines](screenshots/page.png)

## Inspect a word

1. Tap the first word. The panel shows its Arabic text, the chapter name and `2:120:1` (chapter, aayah, position).
2. Choose **Translation**. The API tab shows the request for `2:120`. The resource ID remains a placeholder until you choose a work in an actual integration.
3. Tap **Close details** or use Escape. Focus returns to the printed word. With a keyboard, Enter selects the word and moves focus to Close details.

![Selection on the first word and available API groups](screenshots/selection.png)

![The aayah translation operation with the selected reference](screenshots/operation.png)

## Find an Arabic or English source

1. Start the local preview below. Select the same word and tap **Sources**. Choose **Arabic** to see Arabic commentary, layouts and recitation listings.
2. Choose **English** and search for `Saheeh`. The translation listing includes resource ID 20. Search also accepts a source ID or an Arabic name. **Reset** clears both filters.
3. Switch back to **Explore**. The same reference remains selected. If the preview is unavailable, start it and choose **Retry sources**. The printed page and API catalogue work without these credentials.

![Arabic tafsir names in the production source picker](screenshots/arabic.png)

![English search result and resource ID](screenshots/english.png)

## Browse all APIs

1. Tap **Browse all APIs**. The catalogue lists 262 operations from the [official specifications](https://api-docs.quran.foundation/llms.txt) checked on 27 December 2026.
2. Search for `qiraat` to see 11 operations. Select a path to inspect access, the operation ID, parameters, response codes and any pre-live difference. You can also filter by family and access.
3. Choose **Reset**, then search for `deleteComment`. The documented GET changes data. It has no Run action. **Back to page** leaves the catalogue.

![Filtered Qira’at catalogue on a phone](screenshots/catalogue.png)

## Start the local preview

Follow the [workspace setup](../../../README.md#run-locally). Use Node 24 and Python 3. From the repository root on a Mac with the production credentials in Keychain, run the following commands.

```sh
pnpm --filter prototype build:preview
QF_PRODUCTION_CLIENT_ID="$(security find-generic-password -s QF_PRODUCTION_CLIENT_ID -w)" \
QF_PRODUCTION_CLIENT_SECRET="$(security find-generic-password -s QF_PRODUCTION_CLIENT_SECRET -w)" \
python3 apps/prototype/scripts/quran-com-mushaf/preview.py --explorer
```

Open [page 19 locally](http://127.0.0.1:5186/personal-tools/mushaf-explorer/?page=19). The server fetches metadata once at startup, keeps the list in memory and returns a limited projection with no-store. Restart to refresh. Stop with Control-C after review. Keep credentials out of Vite. Use the original preview command without the flag for the [Foundation edition preview](../../../docs/prototype/mushaf.md#qurancom-source).

The source list covers the production translation, tafsir, word translation, chapter introduction, verse media, Mushaf, recitation, chapter reciter and qari collections. The qari filter excludes translated and unclassified sections. Audio categories describe recitation metadata only. No audio or text is downloaded by the picker. Sync-only articles and word transliteration are outside these lists.

## Check the integration

Run `pnpm --filter prototype test mushaf-explorer` and `python3 -m unittest discover -s apps/prototype/scripts/quran-com-mushaf`. After building, run `pnpm --filter prototype exec playwright test --config playwright.pages.config.ts mushaf-explorer`. This uses the production build and bundled guest pages. Use the local preview to confirm actual Foundation access.

The operation index records family, group, method, path, operation ID, access, parameters, response codes and a pre-live comparison. Refresh against the five production specs and the User pre-live spec. Compare by family, method and path. A repeated operation ID can refer to different paths. Compare User operation objects before marking differences. Review every access label again after grant changes. Keep all mutations and identity actions reference-only, including invitation and comment actions registered as GET.
