# Recitation Library

The three sample recordings use synthetic tones. No personal audio, transcripts or recognition models are needed. The screenshots show the local build in WebKit at 390 × 844 with sample chapter data.

## Open the library

For a local route, follow [Prototype setup](../README.md#development) with the Reader service configured. Run `pnpm --filter prototype dev` and choose **Recitation Library** from [Prototype home](http://localhost:5173/personal-tools/).

For a self-contained demo, run `pnpm --filter @scratch-pages/ui storybook` and open [Browse](http://localhost:6006/?path=/story/quran-recitation-library--browse). Storybook supplies a short chapter list and uses a separate database so the demo never displays your saved links. Use synthetic links in stories. Use the app route for shareable references and refresh checks.

## Find a recording

1. Choose **Al-Baqarah**, enter **255** and tap the arrow. Alternatively, enter **2:255** in the opening search field.
2. Refresh [the selected aayah](http://localhost:5173/personal-tools/recitation-library/?ref=2:255). Three recordings should remain. Each dot represents one recording. Aayahs 254 through 258 have 1, 3, 2, 2 and 0 recordings.
3. Use the chevron beside the reference to expand or collapse the results. Tap **258** and then **Add a recording** for guidance. This sample cannot save files.

<img src="screenshots/browse.png" alt="Surahs in mushaf order with three samples for Al-Baqarah" width="270"> <img src="screenshots/empty.png" alt="No recordings at 2:258 and an Add a recording button" width="270">

## Save and correct a link

The [approved L2 sheet](design-history/recitation-library/decision.md#l2-approval) saves links in IndexedDB on this device. Anyone using this browser profile can see them, even after sign-out. Clearing website data or running low on space can erase them. Use a browser profile only you can access and keep original recordings in Files or Voice Memos.

1. Start with an empty profile at **2:258** or open the [No Recordings story](http://localhost:6006/?path=/story/quran-recitation-library--no-recordings). Choose **Add a link**, enter `https://example.org/listen`, set the last aayah to **260** and enter **Sample reader**.
2. Try **257** as the last aayah. **Preview** should explain the reversed range and retain the link. Correct it to **260**. Preview should show Al-Baqarah and **2:258–260**.
3. **Check recovery** writes, reads and removes a synthetic backup, and requests persistent storage where supported. **Save link** stays disabled until the check succeeds. Save, refresh and choose **260**. The bookmark should still appear.
4. Choose **Edit link**, change the first aayah to **259**, preview and save after any recovery prompt. **258** should show zero results. Cancelling an edit should leave the saved range unchanged.
5. For YouTube, paste a permitted watch or short link and enter **65** seconds. **Open source** should open at 1:05. Repeat with a video that disallows embedding. The library opens the source directly and keeps the link editable if playback is unavailable.

<img src="screenshots/preview.png" alt="Preview of Sample reader at 2:258–260 with Save link disabled before recovery" width="270"> <img src="screenshots/saved.png" alt="Saved link with Open source, Edit link and Export links" width="270">

## Recover links in another profile

1. After each edit, choose **Export links**. Keep the JSON file private. It contains URLs, source IDs, reciters, ranges and start times. It contains no audio.
2. In a fresh browser profile, open **Restore links** and choose the file. Restore is available only in an empty library. Refresh and search for **2:259**. Check the edited range and open the source. **2:258** should still be empty.
3. For cleanup, discard the test profile and synthetic download. Keep your main profile and backups intact.

### Storage decision

Use device-only storage. The production Supabase project has insufficient free storage for private sync. Before reconsidering sync, verify the active plan, existing storage usage, projected originals and cleaned copies, replay traffic and per-file limits. Keep originals independently recoverable.

The library sends no recordings or replay traffic to Supabase. It checks estimated space when available before writing and keeps the draft if saving fails.

For a reproducible sizing example, `wc -c *.mp3` in this directory measures three synthetic originals totalling 481,438 bytes. The largest is 240,449 bytes. One equal-size cleaned copy per file would add 481,438 bytes. Ten complete replays of the originals would transfer 4,814,380 bytes if streamed. These figures cover only the samples.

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
