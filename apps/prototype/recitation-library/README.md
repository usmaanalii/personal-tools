# Recitation Library

The three sample recordings use synthetic tones. No personal audio, transcripts or recognition models are needed. The screenshots show the local build in WebKit at 390 × 844 with sample chapter data.

## Open the library

For a local route, follow [Prototype setup](../README.md#development) with the Reader service configured. Run `pnpm --filter prototype dev` and choose **Recitation Library** from [Prototype home](http://localhost:5173/personal-tools/).

For a self-contained demo, run `pnpm --filter @scratch-pages/ui storybook` and open [Browse](http://localhost:6006/?path=/story/quran-recitation-library--browse). Storybook supplies a short chapter list. Use the app route for shareable references and refresh checks.

## Find a recording

1. Choose **Al-Baqarah**, enter **255** and tap the arrow. Alternatively, enter **2:255** in the opening search field.
2. Refresh [the selected aayah](http://localhost:5173/personal-tools/recitation-library/?ref=2:255). Three recordings should remain. Each dot represents one recording. Aayahs 254 through 258 have 1, 3, 2, 2 and 0 recordings.
3. Use the chevron beside the reference to expand or collapse the results. Tap **258** and then **Add a recording** for guidance. This sample cannot save files.

<img src="screenshots/browse.png" alt="Surahs in mushaf order with three samples for Al-Baqarah" width="270"> <img src="screenshots/empty.png" alt="No recordings at 2:258 and an Add a recording button" width="270">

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
