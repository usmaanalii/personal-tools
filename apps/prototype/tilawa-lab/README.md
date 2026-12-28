# Tilawa Lab

Compare [Tilawa](https://tilawa.dev/) with what you hear in your own recordings. The lab runs independently of Tarteel, the Hifz Revision Planner and your account. It checks Hafs memorisation after you stop recording. It does not grade tajweed.

## Prepare the browser

From the repository root with Node 24 and dependencies installed, run `pnpm --filter prototype build:preview` and `pnpm --filter prototype preview --host 127.0.0.1 --port 4279`. Open [Tilawa Lab](http://127.0.0.1:4279/personal-tools/tilawa-lab/) or choose **Technology investigations → Tilawa Lab**. Use a production build on localhost or HTTPS for offline refresh. The development server does not install the offline worker.

1. Choose **Prepare offline** while connected. Allow about 70 MB for the runtime and models. Wait for **Offline ready**.
2. Bookmark the lab URL. Disconnect and refresh that URL in the same browser. The recording controls should return. The suite homepage and account features still need a connection.

## Record or import

1. Choose **Set passage** and leave Al-Ikhlas at 1–4. Choose **Start recording**, allow microphone access and recite. Check that the waveform moves.
2. Choose **Stop recording**. Review opens after processing. Alternatively, use **Import audio** with a short WAV file.
3. Try **Free recitation** with the same clip. Check that the identified references match what you recited.

<img src="screenshots/mic.png" width="300" alt="Recording Al-Ikhlas with a waveform and Stop recording button">

## Review a possible mistake

1. Try another take, skipping the second aayah. Look for an amber underline and a possible omission. Results depend on the audio.
2. Choose **Replay context** to hear the five seconds leading up to the detection and the audio that follows. Choose **Agree** or **False alarm**. The detection time can be later than the mistake.
3. For an overlooked error, pause at that point, choose **Mark missed mistake**, select the aayah and save. Remove an accidental mark with **Remove**.

<img src="screenshots/review.png" width="300" alt="A possible omission at 112:2 with replay and judgement controls">

## Compare and clean up

1. Open **Compare**. Filter by passage. Check the durations, flags, agreed flags, false alarms and missed mistakes. Open a take to listen again.
2. Reload and check that your judgements remain. The example below uses practice labels to exercise the controls.
3. Choose **Delete** and confirm to remove a recording and its review. Anyone using this browser profile can access the takes, even after sign-out. Clearing site data or browser eviction can remove recordings and downloaded files. Keep original files separately.

<img src="screenshots/compare.png" width="300" alt="Two Al-Ikhlas takes of different lengths with manual review totals">

## Evidence and limits

Chromium at 390 × 844 used [Alafasy clips from EveryAyah](https://everyayah.com/data/Alafasy_128kbps/) for 112:1–4 and a second file omitting 112:2. The clean file had no flags. The edited file produced one omitted-word flag at 112:2, word 1. Tilawa still included 112:2 in the tracked passage. Coverage alone cannot establish accuracy. The waveform check used a simulated stream. Repeat with a real microphone and several known errors before relying on the results.

The lab uses @tilawa/core 3.0.0, ONNX Runtime Web, the bundled [Tanzil](https://tanzil.net/) Uthmani text and IndexedDB. The SDK fetches model weights from Tilawa on first setup. Telemetry is disabled. The scoped service worker caches the lab shell and runtime. The SDK caches model bytes separately. See [notices](../public/tilawa-notices.txt).
