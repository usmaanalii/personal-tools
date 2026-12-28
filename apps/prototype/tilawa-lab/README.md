# Tilawa Lab

Compare [Tilawa](https://tilawa.dev/) with what you hear in your own recordings. The lab runs independently of Tarteel, the Hifz Revision Planner and your account. Pronunciation checks are on for new recordings and imports in both modes. Review can flag possible vowel, shaddah, madd and other pronunciation mistakes alongside Hafs memorisation mistakes. Existing takes keep their original results.

## Prepare the browser

From the repository root with Node 24 and dependencies installed, run `pnpm --filter prototype build:preview` and `pnpm --filter prototype preview --host 127.0.0.1 --port 4279`. Open [Tilawa Lab](http://127.0.0.1:4279/personal-tools/tilawa-lab/) or choose **Technology investigations → Tilawa Lab**. Use a production build on localhost or HTTPS for offline refresh. The development server does not install the offline worker.

1. Choose **Prepare offline** while connected. Allow about 70 MB for the runtime and models. Wait for **Offline ready**.
2. Bookmark the lab URL. Disconnect and refresh that URL in the same browser. The recording controls should return. The suite homepage and account features still need a connection.

## Record or import

1. Choose **Set passage** and leave Al-Ikhlas at 1–4. Choose **Start recording**, allow microphone access and recite. The setup controls give way to the Arabic passage. A green highlight follows the most recent word Tilawa recognises. The highlight clears when the tracker loses your place.
2. Try Al-Fatihah 1–7 to see the passage scroll. The highlight shows position only. Choose **Stop recording** for a separate check of the complete audio.
3. **Free recitation** and **Import audio** still identify the passage after recording or import. Neither requires you to follow a live highlight.

<img src="screenshots/mic.png" width="300" alt="Following the highlighted word in Al-Ikhlas 112:3 while recording">

## Review a possible mistake

1. Try another take, skipping the second aayah. Look for an amber underline and a possible omission. Results depend on the audio.
2. Choose **Replay context** to hear the five seconds leading up to the detection and the audio that follows. Choose **Agree** or **False alarm**. The detection time can be later than the mistake.
3. To mark a mistake Tilawa missed, play the recording to that point and tap the aayah number. This pauses playback and saves the mark at the player’s current time.
4. For a more precise mark, tap a word. Choose **Whole word** or tap an enlarged letter with its vowel. For example, tap قُلْ and choose قُ to record a missed dammah. Repeat the same selection to undo it, or choose **Remove** beside the saved mark.
5. Reload and open **Review**. The manual marks should remain separate from Tilawa’s flags. If free recitation finds no passage, use **Mark at playback position** instead.

<img src="screenshots/review.png" width="300" alt="A possible omission at 112:2 with replay and judgement controls">
<img src="screenshots/vowels.png" width="300" alt="Choosing a dammah or sukun on an enlarged letter from the selected word">

## Compare and clean up

1. Open **Compare**. Filter by passage. Check the durations, flags, agreed flags, false alarms and missed mistakes. Open a take to listen again.
2. Reload and check that your judgements remain. The example below uses practice labels to exercise the controls.
3. Choose **Delete** and confirm to remove a recording and its review. Anyone using this browser profile can access the takes, even after sign-out. Clearing site data or browser eviction can remove recordings and downloaded files. Keep original files separately.

<img src="screenshots/compare.png" width="300" alt="Two Al-Ikhlas takes of different lengths with manual review totals">

## Evidence and limits

Chromium at 390 × 844 used [Alafasy clips from EveryAyah](https://everyayah.com/data/Alafasy_128kbps/) for 112:1–4 and a second file omitting 112:2. The edited file triggered one omission flag with pronunciation off. With it on, Tilawa added shaddah and madd flags on the omitted word. Several flags can describe a single mistake. The live check used a simulated stream. Repeat with a real microphone and several known errors before relying on the results.

The lab uses @tilawa/core 3.0.0, ONNX Runtime Web, the bundled [Tanzil](https://tanzil.net/) Uthmani text and IndexedDB. The SDK fetches model weights from Tilawa on first setup. Telemetry is disabled. The scoped service worker caches the lab shell and runtime. The SDK caches model bytes separately. See [notices](../public/tilawa-notices.txt).

Live tracking and recording share a microphone stream. The lab follows the first observed candidate while Tilawa reports a lock inside the chosen range. Review checks the full recorded audio after you stop. Manual marks reflect your own assessment and do not train the model.
