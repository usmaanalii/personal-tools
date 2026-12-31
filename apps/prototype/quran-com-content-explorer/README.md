# Quran.com Explorer

Tap or click a printed word to inspect Quran Foundation data. Hold an aayah number for half a second with your finger or mouse to inspect the whole aayah. The Quran Reader service fetches the selected detail and keeps credentials on the server. The operation catalogue is read-only.

## Open a page

Look for the open book with a magnifying glass in the Prototype directory and the Explorer header. On a phone, tap the three lines to open the page menu. On larger screens, the button also says **Menu**.

Open **Menu → Reading settings**. Choose **Adaptive**, tap **Done** and pinch to resize the text. Immediately tap a word to see its details. Try the last word on the page too. It stays visible above the details on a phone. Choose **Strict Mushaf** to restore the printed lines.

![Quran.com Explorer page menu with Adaptive selected](screenshots/reading-menu.png)

1. In the Prototype directory, choose **Technology investigations → Quran.com Explorer**. For the examples below, use the guest edition, QUL 1405H.
2. Enter `19` in **Page number** and tap **Go**. The first word at the top right is وَلَن. Use the arrows, swipe or open a page directly with `?page=19`.
3. Tap the left arrow for page 20, then the right arrow to return to page 19. The edition follows **Profile → Reading**.

Press **←** for the next page or **→** for the previous page. In a text field the arrows move the cursor. On the Explorer tabs they move between tools.

![Page 19 with navigation and tools along the bottom](screenshots/page.png)

## Read without menus

1. Tap or click the page background or a side margin. The menus disappear while the printed lines stay in place. A short tap or click on an aayah number also hides the menus.
2. Swipe to another page or use the arrow keys. Tap the background again to restore the menus, or tap a printed word to open its tools. With a keyboard, focus **Hide page controls** or **Show page controls** and press Enter.
3. On phones the controls overlay the page. Hide them to reach any covered lines. On desktop the tools sit on the right. In short landscape windows, scroll vertically to read the whole page.

![Page 19 with both menus hidden](screenshots/reading.png)

## Search the Quran

1. Open [page 19](https://usmaanalii.github.io/personal-tools/quran-com-content-explorer/?page=19). Tap وَلَن and choose **Search**. You can also search without selecting a word.
2. Enter `mercy` and press **Search** for English advanced search. Try `الرحمن` for Arabic quick search. The Reader chooses the mode from the script. Use one script per search. The results show Arabic text, an English translation and its source.
3. Expand **API response** to inspect the Reader request and JSON for each page of matches. **More results** follows the next cursor when available. **Limited coverage** means the results may omit matching aayaat.
4. Collapse the response and choose **Open 2:64** in the results for `mercy`. In QUL 1405H, look for **Aayah 2:64** on page 10. Use browser Back to return to the previous page, selection and search position.
5. Try `كتاب book`. A message explains how to correct the query. If the service fails, choose **Retry search**. The **API** tab still searches the local catalogue.

![English advanced search and an aayah result](screenshots/search.png)

![Arabic quick search for الرحمن](screenshots/quick.png)

![Reader search request and JSON response](screenshots/json.png)

## Inspect a word

1. Tap the first word. The panel shows its Arabic text, the chapter name and `2:120:1` (chapter, aayah, position).
2. Choose **Translation** in the API list to see the documented request for `2:120`. The resource ID is a placeholder in the catalogue.
3. Tap **Close details** or use Escape. Focus returns to the printed word. With a keyboard, Enter selects the word and moves focus to Close details.

![Selection on the first word and available API groups](screenshots/selection.png)

![The aayah translation operation with the selected reference](screenshots/operation.png)

## Inspect a whole aayah

1. Open [page 19](https://usmaanalii.github.io/personal-tools/quran-com-content-explorer/?page=19) in the guest edition and hold the ١٢٠ marker on the third line. **Aayah 2:120** opens with **Quran text** selected. With a keyboard, focus **Aayah 2:120** and press Enter. Escape returns focus to the marker.
2. Choose **Uthmani**, **Imla’i**, **IndoPak** or a simplified script. The panel changes while the printed page stays in place. Scroll past the text for the Foundation page number, juz, hizb, rubʿ, ruku and manzil.
3. Open **API response** or the **API** tab to see the request and selected JSON fields. **Quran text** and **Word by word** share one response. **Explore** returns to the selected tool.

![Aayah 2:120 selected from its numbered marker](screenshots/marker.png)

## Explore words, layouts and introductions

1. Tap the first word on page 19 and choose **Word by word**. Check the selected word, English meaning and transliteration above the list. A word needs a unique position and matching spelling. If the printed and provider words differ, the panel flags the mismatch and keeps the Foundation list separate.
2. Choose **Mushaf layouts**. Compare page counts, lines per page, font identifiers and readings. To change the printed edition use **Profile → Reading**. In the guest edition, select the first word on [page 121](https://usmaanalii.github.io/personal-tools/quran-com-content-explorer/?page=121) and open **Quran text**. For 5:77 the Foundation response reports page 120.
3. Choose **Introduction**. Switch between **English** and **Arabic**. Check the source and resource ID above the text. Open **API** to see the request for that chapter and language.

![The selected word above the word list](screenshots/words.png)

![A sample Mushaf layout with its line and page counts](screenshots/layouts.png)

![Arabic introduction with the source and language selector](screenshots/intro.png)

## Listen to a word, aayah or chapter

1. On [page 19](https://usmaanalii.github.io/personal-tools/quran-com-content-explorer/?page=19), tap the first word, then **Audio**. Press Play to hear 2:120. With Mishari Rashid al-`Afasy, ID 7, the first word spans 130–1240 ms.
2. Choose **Word** to hear only وَلَن. If you started from a marker, tap a printed word first. The player withholds a recording when the selected Arabic does not match.
3. Choose **Chapter**, then **Go to 2:120** and Play. The default recording seeks to about 42 minutes 34 seconds. Reciter names can repeat. Compare the style and ID within each list.
4. Open **API** to compare the selected provider request with the filtered JSON. Offsets use milliseconds from the start of that recording. A range can cover several words. Missing timing leaves Play available.
5. Close the panel or change page to stop playback. If the recording fails, try **Retry playback** or another reciter. **Retry audio** repeats a failed metadata request.

![Aayah audio and first word timing](screenshots/audio.png)

![Word recording for the first word](screenshots/word-audio.png)

![Chapter player at the aayah start](screenshots/chapter-audio.png)

![Audio provider request and selected response fields](screenshots/audio-api.png)

## Check Qira’at access

1. Select a word or marker, choose **Qira’at**, then **API**. The recorded 403 shows the production permission check for readers, transmitters, junctures and matrices. It records the example requests from 28 December 2026.
2. Scroll to the 11 operations. Open a verse operation to see its path with the selected reference. Browsing these entries makes no provider request. A production grant for `qiraat.read` is needed before displaying readings.

![Qira’at permission notice](screenshots/qiraat.png)

![Recorded response and the checked paths](screenshots/qiraat-api.png)

## Study a passage

1. Open [page 19](https://usmaanalii.github.io/personal-tools/quran-com-content-explorer/?page=19) as a guest. Hold ١٢٠ or tap the first word. Under **Explore**, open **Study · Tafsir, translations and more**.
2. Pick **Ibn Kathir (Abridged)**. Look for ID 169 and the full range 2:120–2:121. Choose **ابن كثير** to read Arabic right to left. The source picker lets you return to the aayah tools above a long commentary.
3. Choose **A. Maududi (Tafhim commentary)**. Find footnote 177127. Open **API** to inspect the provider paths and filtered JSON. A missing note leaves the translation readable.
4. Choose **Related aayaat**, then **Open 2:76**. The saved edition determines the destination page. Use browser Back to return to 2:120 and the related list.
5. Try **Hadith** and **Answers** in English and Arabic. The preview requests up to ten records or 50 related passages. An empty result differs from a failed request, which offers **Retry study**.
6. **Verse media** shows catalogue metadata only. **Reflections** explains the production access denial. The app requests no private posts.

![Tafsir source and the two-aayah range](screenshots/tafsir.png)

![Plain-text study result in the API tab](screenshots/study-api.png)

![Translation and attributed footnote](screenshots/notes.png)

![Links to the first and last aayah of a related passage](screenshots/related.png)

## Read a live translation

1. Select the first word on [page 19](https://usmaanalii.github.io/personal-tools/quran-com-content-explorer/?page=19). Under **Explore**, tap **Read translation**. The panel shows Saheeh International, resource 20, and the English text for `2:120`.
2. Open **API response** or switch to **API**. Check the request path, status, environment, verse key and attribution. The JSON contains selected fields. The service removes markup and footnote markers. Switching tabs keeps the same translation.
3. Select the first word after the ١٢٠ marker. The panel changes to `2:121` and clears the previous result. If the request fails, **Retry translation** repeats only the selected read. Closing details ends the preview.

![The selected aayah with Saheeh International attribution](screenshots/translation.png)

![Expanded API response showing the request path and filtered JSON](screenshots/response.png)

## Find an Arabic or English source

1. Select the same word and tap **Sources**. Choose **Arabic** to see Arabic commentary, layouts and recitation listings.
2. Choose **English** and search for `Saheeh`. The translation listing includes resource ID 20. Search also accepts a source ID or an Arabic name. **Reset** clears both filters.
3. Switch back to **Explore**. The same reference remains selected. If the list is unavailable, choose **Retry sources**. The printed page and catalogue remain usable.

![Arabic tafsir names in the production source picker](screenshots/arabic.png)

![English search result and resource ID](screenshots/english.png)

## Browse all APIs

1. Tap **Browse all APIs**. The catalogue lists 262 operations from the [official specifications](https://api-docs.quran.foundation/llms.txt) checked on 27 December 2026.
2. Search for `qiraat` to see 11 operations. Select a path to inspect access, the operation ID, parameters, response codes and any pre-live difference. You can also filter by family and access.
3. Choose **Reset**, then search for `deleteComment`. The documented GET changes data. It has no Run action. **Back to page** leaves the catalogue.

![Filtered Qira’at catalogue on a phone](screenshots/catalogue.png)

## Start the local preview

The published client uses the [Reader configuration](../README.md#quran-api-setup) for all live reads. For a metadata-only development preview without Supabase configuration, follow the [workspace setup](../../../README.md#run-locally). Use Node 24 and Python 3. From the repository root on a Mac with production credentials in Keychain, run the following commands.

```sh
pnpm --filter prototype build:preview
QF_PRODUCTION_CLIENT_ID="$(security find-generic-password -s QF_PRODUCTION_CLIENT_ID -w)" \
QF_PRODUCTION_CLIENT_SECRET="$(security find-generic-password -s QF_PRODUCTION_CLIENT_SECRET -w)" \
python3 apps/prototype/scripts/quran-com-mushaf/preview.py --explorer
```

Open [page 19 locally](http://127.0.0.1:5186/personal-tools/quran-com-content-explorer/?page=19). The server fetches metadata once at startup, keeps the list in memory and returns a limited projection with no-store. Restart to refresh. Stop with Control-C after review. Keep credentials out of Vite. Use the original preview command without the flag for the [Foundation edition preview](../../../docs/prototype/mushaf.md#qurancom-source).

The source list covers the production translation, tafsir, word translation, chapter introduction, verse media, Mushaf, recitation, chapter reciter and qari collections. The qari filter excludes translated and unclassified sections. Audio categories describe recitation metadata only. No audio or text is downloaded by the picker. Sync-only articles and word transliteration are outside these lists.

## Check the integration

Run `pnpm --filter prototype test quran-com-content-explorer`, `pnpm test:functions` and `pnpm test:api-docs`. Use the published page for live checks. The browser should send only the aayah key to the [translation endpoint](../../../docs/architecture/edge-function-contracts.md#qurancom-content-explorer). Foundation credentials stay on the server.

The operation index records family, group, method, path, operation ID, access, parameters, response codes and a pre-live comparison. Refresh against the five production specs and the User pre-live spec. Compare by family, method and path. A repeated operation ID can refer to different paths. Compare User operation objects before marking differences. Review every access label again after grant changes. Keep all mutations and identity actions reference-only, including invitation and comment actions registered as GET.
