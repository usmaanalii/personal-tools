# Recitation Trial

Listen to one original M4A and check suggested passages on the device. The [approved trial and review sheets](../recitation-library/design-history/recitation-library/decision.md#optional-recognition) are separate from [manual library import](../recitation-library/README.md#import-a-voice-memo). The trial has no save, sync, cleanup or export. Closing the memo or leaving the page clears the working list.

## Prepare offline

1. From the repository root run `pnpm build` and `pnpm --filter prototype preview --host 127.0.0.1 --port 4279`. Open [Recitation Trial](http://127.0.0.1:4279/personal-tools/recitation-trial/) or choose **Technology investigations → Recitation Trial**. Use a production build on HTTPS or localhost. The development server lacks the offline page and size manifest.
2. Visit online once to cache the page for manual use. Choose **Check download size** to request the pinned release metadata. The total includes the worker with its Qur’an reference, WASM, filters, vocabulary and weights before HTTP compression. **Wait for Wi-Fi** defers setup until you check again. Safari cannot reliably tell the page which connection you are using.
3. On Wi-Fi, choose **Download**. Keep the tab visible. **Cancel** drops an incomplete download. After **Ready offline**, disconnect and reload the same URL. **Remove model** clears the recognition files and leaves the page available. After eviction the trial asks again. If the page itself was evicted, reconnect to reopen it.

<img src="screenshots/setup.png" width="270" alt="The trial offers file selection, a size check and manual entry"> <img src="screenshots/offline.png" width="270" alt="The cached trial with a synthetic M4A ready for analysis">

## Check a passage

1. Tap **Choose M4A** and select a file from Files. Press play to hear the original. The [synthetic tone](../tests/prototypes/quran/rumble.m4a) is suitable for playback tests. A tone has no recitation to identify.
2. Choose **Analyse memo**. Keep listening while progress advances. Check each inclusive range in order. **Hear start** and **Hear end** play from up to three seconds before the estimated edge and continue through the original.
3. **Edit** a range, its times in seconds or either uncertainty flag. Choose **Update passage** or **Discard**. **Enter manually** also works before setup and after **No confident match**. Repeating analysis replaces automatic suggestions and retains edits for the open memo.
4. If the screen locks or the app goes into the background, return and choose **Restart**. If Safari unloaded the tab, reselect the original. After a failed download free space or reconnect, then check the size again. For invalid audio, choose **Close memo** and try a playable M4A. The original stays in Files.

<img src="screenshots/review.png" width="270" alt="A synthetic result with separate start and end playback buttons"> <img src="screenshots/edit.png" width="270" alt="Correcting the first and last aayah and uncertain edges on the device">

## Distribution and matching

- The browser requests [mrmuminov’s pinned int8 release](https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar/tree/8610befc93003013c54570f3c0b5319111dc0d35) directly over HTTPS. No weights are mirrored in Git or Pages. The trial requires matching revision metadata, CC BY 4.0 and positive file sizes before offering the download. It checks the downloaded byte counts and stores the assets in a dedicated IndexedDB database in blocks up to 4 MiB. Review the [credits and licences](../public/recitation-trial-notices.txt) and upstream card before public rollout.
- One setup uses one anonymous metadata call and three file resolutions. [Hub rate limits](https://huggingface.co/docs/hub/rate-limits) are shared per IP and can change. The published anonymous limits are 500 API requests and 3,000 resolutions per five minutes. A blocked request, unavailable file or rate limit leaves manual entry available. No paid endpoint, account, memo name, audio, transcript or labels are needed for setup.
- ONNX Runtime Web 1.31.1 runs single-threaded WASM in a dedicated worker. Audio decodes to 16 kHz mono in memory. Very long memos can exhaust available memory. The worker uses 24-second windows starting every 20 seconds until the last sample is covered. The [log-mel and CTC implementation](acoustic.ts) follows the [public FastConformer experiment](https://github.com/ahmadshah2103/rattil/blob/c9dfaa15f9097260e6f4a9084f1d9d6cd572c454/research/scripts/pair/fc.py).
- The [matcher](matcher.ts) normalises a private in-memory copy of the [Tanzil](https://tanzil.net/) reference from Tilawa 3.0.0. It requires a unique contiguous run with at least three distinct words and evidence beyond the overlap. Short or repeated phrases may have no match. Adjacent forward runs join, repeats and surah changes can produce separate entries. Silence and Al-Fatihah do not mark a new rak‘ah. Approximate cues are for listening only.

## Evidence and limits

The 390 × 844 WebKit screenshots use synthetic audio and a tiny constant-output ONNX fixture. Its fixed 112:1–2 result tests delivery, playback and review. It says nothing about recognition accuracy. Run `pnpm --filter prototype test recitation-trial` for matching and recovery and `pnpm --filter prototype test:e2e recitation-trial` for the browser journeys. Run `pnpm --filter @scratch-pages/ui storybook` for [Setup](http://localhost:6006/?path=/story/quran-recitation-trial--setup), [Review](http://localhost:6006/?path=/story/quran-recitation-trial--review), [No match](http://localhost:6006/?path=/story/quran-recitation-trial--no-match) and [Interrupted](http://localhost:6006/?path=/story/quran-recitation-trial--interrupted). Storybook simulates the download and predictions.

[#254](https://github.com/usmaanalii/personal-tools/issues/254) still needs the live pinned download, licence and cross-origin checks, a physical iPhone Safari run and comparison with the Mac baseline. Compare identical files, model revision and window boundaries including the short tail. Check playback during analysis, lock and app switching, cancellation, low storage, removal, re-entry and VoiceOver. Keep filenames, labels, transcripts and private results off GitHub.
