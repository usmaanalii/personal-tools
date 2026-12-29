# Recitation Library

The three sample recordings use synthetic tones. No personal audio, transcripts or recognition models are needed. The screenshots show the local build in WebKit at 390 × 844 with sample chapter data.

## Open the library

For a local route, follow [Prototype setup](../README.md#development) with the Reader service configured. Run `pnpm --filter prototype dev` and choose **Recitation Library** from [Prototype home](http://localhost:5173/personal-tools/).

For a self-contained demo, run `pnpm --filter @scratch-pages/ui storybook` and open [Browse](http://localhost:6006/?path=/story/quran-recitation-library--browse). Storybook supplies a short chapter list and uses a separate database so the demo never displays your saved links. Use synthetic links in stories. Use the app route for shareable references and refresh checks.

## Find a recording

1. Choose **Al-Baqarah**, enter **255** and tap the arrow. Alternatively, enter **2:255** in the opening search field.
2. Refresh [the selected aayah](http://localhost:5173/personal-tools/recitation-library/?ref=2:255). Three recordings should remain. Each dot represents one recording. Aayahs 254 through 258 have 1, 3, 2, 2 and 0 recordings.
3. Use the chevron beside the reference to expand or collapse the results. Tap **258** to see an empty result. **Add a recording** works from any reference.

<img src="screenshots/browse.png" alt="Surahs in mushaf order with three samples for Al-Baqarah" width="270"> <img src="screenshots/empty.png" alt="No recordings at 2:258 and an Add a recording button" width="270">

## Find recordings by words or reciter

**+ Add a recording** opens the import sheet. Below it, **Recordings** and **Reciters** switch library views. A checkmark shows the active view. Tap it again to return to the previous list.

Choose **Reciters** before typing a private name. **Find a reciter** filters the local library and never sends your input to the Quran Reader service. The opening field also recognises an exact reciter name once the library has loaded. Other word searches go to the Reader, including partial names and misspellings.

When you type, a white outline follows the rounded search field. On a slow connection, placeholder rows appear while the library loads surahs or searches for words. Loading messages remain available to screen readers.

Each result shows up to two lines of Arabic and two of English, followed by the translation credit. For a match late in the aayah, the opening words come first, then an ellipsis and the highlighted phrase with nearby words. If the library can’t locate the phrase in one language, it shows the opening words in that language.

1. In the opening field, try **سنة ولا نوم**, **His throne** or **kursi**. For **kursi**, check the Arabic and English highlights in **Al-Baqarah 2:255** and **Sad 38:34**. The Reader also suggests **An-Naml 27:26** for “throne”. Look for **ٱلْعَرْشِ** there. The library skips unrelated suggestions for **kursi**. Choose **Al-Baqarah 2:255** to see the same three samples as for **2:255**. Other transliterations may miss a match.
2. Play **Sample A**, open the player and collapse it. Choose **Back to search results** to return to the match and its translation credit. For a longer list, search for **Allah**, choose **Next results**, open a match and go back. You should still be on page two.
3. A search with no text matches shows a message in the results sheet. A matching aayah with nothing saved opens **0 recordings**. If search fails, choose **Retry search** or enter **2:255** directly.
4. Choose **Reciters**, type **Sample A** and tap the arrow. Only Sample A should appear. Expand the player and collapse it. Al-Baqarah should stay open. Each recording counts once per reciter and once in each surah it covers, even with repeated starts. Tap the name to see all reciters again.
5. Import a synthetic memo at **2:255** with a blank name. Choose **Reciters** and expand **Unknown reciter**. Choose **Edit recording**, enter **Sample Reader With A Very Long Display Name** and save. Only the renamed reciter and their original passages should appear. Try the full name in **Find a reciter**. Sample A, B and C should stay hidden.
6. Choose **Reciters** again to see all recordings at 2:255. Rename the imported recording from this list. Saving should open the new name on its own.

The [Words story](http://localhost:6006/?path=/story/quran-recitation-library--words) uses a sample excerpt for “kursi”. The [Reciters story](http://localhost:6006/?path=/story/quran-recitation-library--reciters) opens Sample A. Use the app with the Reader configured for other phrases and pagination.

<img src="screenshots/search-loading.png" alt="Rounded focus outline and three placeholder rows while word matches load" width="270"> <img src="screenshots/words.png" alt="Aayah openings and highlighted Arabic and English matches for 2:255 and 38:34" width="270">

<img src="screenshots/reciters.png" alt="Sample A expanded to show its recording in Al-Baqarah" width="270"> <img src="screenshots/renamed.png" alt="The renamed reciter expanded with one recording, separate from the three samples" width="270">

## Import a Voice Memo

The [approved import sheet](design-history/recitation-library/decision.md#import-one-original) saves one local copy per original. Anyone using the same browser profile can play it, even after sign-out. Keep the original in Voice Memos and an unchanged M4A in Files. No account, cleanup or recognition is required.

1. For a test, save [the synthetic tone](../tests/prototypes/quran/tone.m4a) to Files. Open **2:253** and choose **Add a recording**, or open the [Import Memo story](http://localhost:6006/?path=/story/quran-recitation-library--import-memo) with synthetic data only.
2. Choose **From Files** and preview the M4A. Check the date and place. The library reads the MP4 creation date in UTC and coordinates when the file contains a supported location tag. You can correct or clear either field and leave the reciter blank.
3. Set **Last aayah** to **257**. Choose **Add passage**, then **Add another passage**. Enter **260** through **262** and **05:10**. Alternatively, seek in the preview and choose **Use current time**.
4. Choose **Add passage** and review the ranges. Use separate entries for other surahs or repeated passages. **Cancel** discards the draft. Only **Save recording** changes search results.
5. Refresh and check **2:255** and **2:261**. Both should find the same original. **2:259** should have no match. Play starts at the beginning. Open the player and choose **Jump to 2:260–262** to hear the tone at 5:10. Playback continues on the original timeline.

<img src="screenshots/import.png" alt="Preview with editable date, place, reciter and passage start" width="270"> <img src="screenshots/review.png" alt="Review of two occurrences of 2:261 at 0:12 and 5:10" width="270">

## Find and edit a recording

1. Choose **Recordings**. Search by part of a place or a date in YYYY-MM-DD format. The newest dated recordings appear first.
2. Choose **Edit recording**. Add a repeated passage at another time. Save and check that one result offers both starts. Use **Edit** to clear a start, then choose **Update passage** and **Save recording**. The range remains searchable and playable. **Remove** drops the whole occurrence on save.

<img src="screenshots/recordings.png" alt="One recording found by date with two starts and an Export markers action" width="270">

## Preview and undo cleanup

Only saved imports offer [Clean up audio](design-history/recitation-library/decision.md#preview-cleanup). The browser keeps the M4A and saves the accepted preview as a separate 16-bit WAV at 44.1 kHz. Long recordings need extra memory and storage. Marker backups always refer to the original and exclude cleanup.

1. Open the [Cleanup story](http://localhost:6006/?path=/story/quran-recitation-library--cleanup) in a fresh browser profile. It uses [a synthetic M4A](../tests/prototypes/quran/rumble.m4a) with a low rumble and a pause in the higher tone. In the app, import that file at 2:264 with starts at 00:01 and 00:07, save and choose **Clean up audio**.
2. Drag the left handle to choose the start and the right handle to choose the end. You can also pause the audio and tap **Use current time** under either field. Both times refer to the original recording, even when you pick a point in the edited preview.
3. For a precise cut, type **00:02** for Start and **00:10** for End. You can include fractions, such as **00:02.5**. Try **Reduce low background rumble**. Switch between **Original** and **Edited preview** and press play in each. The 00:02 to 00:10 preview should last eight seconds and keep the pause.
4. Drag the start past 00:01 and back. The **Outside trim** warning should appear and clear without moving the handles. With speech, check the opening takbeer, sustained sounds and closing syllables. If words sound clipped or distorted, adjust the edges, turn off the filter or choose **Cancel**. After each change, preview the new cut before saving. If processing fails, cancel and play the unchanged recording.
5. Confirm the review and choose **Keep edit**. Reload the app and play from the kept opening. The 0:07 marker should jump to 0:05. The 0:01 marker should say **Outside trim**. Correct it in **Edit recording** using the original timeline, or widen the trim.
6. Choose **Edit cleanup** and **Restore original**. Both original starts should be available again. If another tab saved changes, reload before editing. Discard the disposable profile after testing.

<img src="screenshots/cleanup.png" alt="Eight-second edited preview with an excluded passage marker" width="270"> <img src="screenshots/undo.png" alt="Saved trim with a Restore original action" width="270">

## Recover a recording

1. Choose **Export markers** after each save. Keep the JSON private. It contains the file fingerprint, date, place, reciter, ranges and starts. Audio stays separate.
2. In a fresh profile, choose **Add a recording** and select the same M4A. Before adding passages, choose **Restore markers** and select the JSON. Review and save. A renamed copy works if its bytes match. Re-encoding the recording changes its fingerprint.
3. If storage fills up or a write fails, keep the sheet open, free space and retry. The draft lasts only while the sheet stays open. After an interruption that closes the page, check **Recordings** before importing again. The library rejects duplicate audio.
4. If preview fails, select a playable M4A. If website data disappears, restore from both files. For test cleanup, discard only the disposable profile and synthetic downloads.

<img src="screenshots/interrupted.png" alt="A simulated interrupted save with the draft still available" width="270">

## Save and correct a link

The [approved L2 sheet](design-history/recitation-library/decision.md#l2-approval) saves links in IndexedDB on this device. Anyone using this browser profile can see them, even after sign-out. Clearing website data or running low on space can erase them. Use a browser profile only you can access and keep original recordings in Files or Voice Memos.

1. Start with an empty profile at **2:258** or open the [No Recordings story](http://localhost:6006/?path=/story/quran-recitation-library--no-recordings). Choose **Add a link**, enter `https://example.org/listen`, set the last aayah to **260** and enter **Sample reader**.
2. Try **257** as the last aayah. **Preview** should explain the reversed range and retain the link. Correct it to **260**. Preview should show Al-Baqarah and **2:258–260**.
3. **Check recovery** writes, reads and removes a synthetic backup, and requests persistent storage where supported. **Save link** stays disabled until the check succeeds. Save, refresh and choose **260**. The bookmark should still appear.
4. Choose **Edit link**, change the first aayah to **259**, preview and save after any recovery prompt. **258** should show zero results. Cancelling an edit should leave the saved range unchanged.
   To rename the reciter, choose **Reciters**, expand **Sample reader** and choose **Edit link**. Change the name, preview and save. The new name should stay expanded with the same link.
5. For YouTube, paste a permitted watch or short link and enter **65** seconds. **Open source** should open at 1:05. Repeat with a video that disallows embedding. The library opens the source directly and keeps the link editable if playback is unavailable.

<img src="screenshots/preview.png" alt="Preview of Sample reader at 2:258–260 with Save link disabled before recovery" width="270"> <img src="screenshots/saved.png" alt="Saved link with Open source, Edit link and Export links" width="270">

## Recover links in another profile

1. After each edit, choose **Export links**. Keep the JSON file private. It contains URLs, source IDs, reciters, ranges and start times. It contains no audio.
2. In a fresh browser profile, open **Restore links** and choose the file. Restore is available only in an empty library. Refresh and search for **2:259**. Check the edited range and open the source. **2:258** should still be empty.
3. For cleanup, discard the test profile and synthetic download. Keep your main profile and backups intact.

### Storage decision

Use device-only storage. The production Supabase project has insufficient free storage for private sync. Before reconsidering sync, verify the active plan, existing storage usage, projected originals and cleaned copies, replay traffic and per-file limits. Keep originals independently recoverable.

The library sends no recordings or replay traffic to Supabase. It checks estimated space when available before writing and keeps the draft if saving fails.

IndexedDB stores the audio bytes and metadata together. A direct File write failed in a private WebKit test context. Storing the bytes allowed the same synthetic M4A to reopen in WebKit and Chromium.

For a reproducible sizing example, `wc -c *.mp3` in this directory measures three synthetic originals totalling 481,438 bytes. The largest is 240,449 bytes. Ten complete replays of the originals would transfer 4,814,380 bytes if streamed. These figures cover only the samples. For an imported recording, an eight-second mono edit uses 705,644 bytes including the WAV header.

## Listen and jump

1. At **2:255**, play **Sample A**. It starts at the beginning of the 2:253–257 recording. Each 12-second section has a different pitch.
2. Pause and resume from the bottom bar. Tap the sample name to open the player. Scrub or skip 15 seconds each way. **Jump to 2:255** starts at 0:24. Playback continues past 0:36.
3. Collapse the player. The selection and scroll position should stay put. Play **Sample B** and seek manually. It has no marker.

<img src="screenshots/playing.png" alt="Three results at 2:255 with Sample A playing in the bottom bar" width="270"> <img src="screenshots/player.png" alt="Expanded player with a seek bar, 15-second skips and the 2:255 marker" width="270">

## Recover a sample

1. In browser developer tools, block the MP3 request containing `255-257` before playing Sample B. The results should stay visible with **Recording unavailable**.
2. Remove the block and choose **Retry**. Sample B should start without another search.

<img src="screenshots/missing.png" alt="Retry for an unavailable Sample B with all three results still visible" width="270">

## Check on iPhone

Open the app on an iPhone in Safari. With VoiceOver, confirm the selected aayah and each count are announced. Zoom to 200% and check that controls remain reachable and at least 44 × 44 CSS pixels. Interrupt playback, then return to Safari and check that the controls reflect the actual audio state and the selection survives.
