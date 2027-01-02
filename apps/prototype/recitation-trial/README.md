# Recitation Trial

Listen to one original M4A and check suggested passages on the device. The [approved trial and review sheets](../recitation-library/design-history/recitation-library/decision.md#optional-recognition) are separate from [manual library import](../recitation-library/README.md#import-a-voice-memo). The trial has no save, sync, cleanup or export. Closing the memo or leaving the page clears the working list.

## Prepare offline

1. From the repository root run `pnpm build` and `pnpm --filter prototype preview --host 127.0.0.1 --port 4279`. Open [Recitation Trial](http://127.0.0.1:4279/personal-tools/recitation-trial/) or choose **Technology investigations → Recitation Trial**. Use a production build on HTTPS or localhost. The development server lacks the offline page and size manifest.
2. Visit online once to cache the page for manual use. Choose **Check download size** to request the pinned release metadata. The total includes the worker with its Qur’an reference, WASM, filters, vocabulary and weights before HTTP compression. **Wait for Wi-Fi** defers setup until you check again. Safari cannot reliably tell the page which connection you are using.
3. On Wi-Fi, choose **Download**. Keep the tab visible. **Cancel** drops an incomplete download. After **Ready offline**, disconnect and reload the same URL. **Remove model** clears the recognition files and leaves the page available. After eviction the trial asks again. If the page itself was evicted, reconnect to reopen it.

Before testing an update, finish your review, visit the trial online, close every trial tab, then reopen and refresh it.

<img src="screenshots/setup.png" width="270" alt="The iPhone trial offers Choose M4A, instructions for dragging a recording, a size check and manual entry"> <img src="screenshots/offline.png" width="270" alt="The cached trial with a synthetic M4A ready for analysis">

## Open one memo

Open the trial first, then choose one method.

- **On iPhone**, open Voice Memos. Hold a recording in the list and slide it until it lifts. Keep holding it while you switch back to Safari with another finger. Release anywhere on the empty trial.
- **On desktop**, drag one M4A onto the page or copy the file and press **⌘V** on Mac or **Ctrl+V** on other keyboards.
- **On any device**, select **Choose M4A** to open a file. On iPhone, you can save a recording from Voice Memos using **Share → Save to Files** first.

Press play to hear the original before downloading recognition. The [synthetic tone](../tests/prototypes/quran/rumble.m4a) works for playback tests. It has no recitation to identify.

The trial accepts a drop or paste only while **Choose M4A** is available. Finish any edits and tap **Close memo** before opening a different recording. Closing clears your review.

## Check a passage

1. Open a memo and check for **Ready offline**. You can also use **Enter manually** without setting up recognition.
2. Choose **Analyse memo**. Keep listening while progress advances. Check each inclusive range in order. **Hear start** and **Hear end** play from up to three seconds before the estimated edge and continue through the original.
3. **Edit** a range, its times in seconds or either uncertainty flag. Choose **Update passage** or **Discard**. **Enter manually** also works before setup and after **No confident match**. Repeating analysis replaces automatic suggestions and retains edits for the open memo.
4. Keep the tab open during analysis. The trial asks the browser to keep the screen awake while the tab is visible. You can switch apps or lock the screen. Safari may pause analysis until you return. If the tab stays in memory, the same analysis continues and keeps your edits. If Safari reloads the page, select the original again and start over. Closing or reloading clears the review.
5. Keep the tab visible during model downloads. After a failed download free space or reconnect, then check the size again. For invalid audio, choose **Close memo** and try a playable M4A. The original stays in Files.

<img src="screenshots/review.png" width="270" alt="A synthetic result with separate start and end playback buttons"> <img src="screenshots/edit.png" width="270" alt="Correcting the first and last aayah and uncertain edges on the device">

## Distribution and matching

- The browser requests [mrmuminov’s pinned int8 release](https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar/tree/8610befc93003013c54570f3c0b5319111dc0d35) directly over HTTPS. No weights are mirrored in Git or Pages. The trial requires matching revision metadata, CC BY 4.0 and positive file sizes before offering the download. It checks the downloaded byte counts and stores the assets in a dedicated IndexedDB database in blocks up to 4 MiB. Review the [credits and licences](../public/recitation-trial-notices.txt) and upstream card before public rollout.
- One setup uses one anonymous metadata call and three file resolutions. [Hub rate limits](https://huggingface.co/docs/hub/rate-limits) are shared per IP and can change. The published anonymous limits are 500 API requests and 3,000 resolutions per five minutes. A blocked request, unavailable file or rate limit leaves manual entry available. No paid endpoint, account, memo name, audio, transcript or labels are needed for setup.
- The three release files total 173,930,004 bytes. The graph (`onnx/model_int8.onnx`) is 173,847,393 bytes, the 80 × 257 float32 filter bank (`onnx/fb.bin`) is 82,240 bytes and `vocab.json` is 371 bytes. Add the worker and WASM sizes in the build’s `recitation-trial/sizes.json` to reproduce the quote. A protected preview uses the browser’s existing session for these same-origin requests. Requests to Hugging Face omit credentials and the referrer.
- Keep the [model and NVIDIA credits](../public/recitation-trial-notices.txt) with the [CC BY 4.0 licence](https://creativecommons.org/licenses/by/4.0/). Redistribution requires attribution, a licence link and an indication of any changes. The [Tanzil terms](https://tanzil.net/docs/Text_License) require verbatim text, a source link and the copyright notice. The worker retains the notice in the packed reference.
- ONNX Runtime Web 1.31.1 runs single-threaded WASM in a dedicated worker. Audio decodes to 16 kHz mono in memory. Very long memos can exhaust available memory. The worker uses 24-second windows starting every 20 seconds until the last sample is covered.
- Follow the model author’s [feature extraction](https://huggingface.co/spaces/mrmuminov/quran-recitation-asr/blob/aaaea9b6c2e69df34890617d38235188938950f6/mel.js) and [decoder](https://huggingface.co/spaces/mrmuminov/quran-recitation-asr/blob/aaaea9b6c2e69df34890617d38235188938950f6/app.js). For 24 seconds, normalise 2,400 valid frames and leave the last column of the `[1, 80, 2401]` input zero. Pass 2,400 as the int64 `lengths` value. The pinned graph returns 602 rows in `log_probs`, but `out_lengths` selects only 600. Use the returned length for every window. The 62 vocabulary characters are in index order, with CTC blank at index 62.
- Before applying the mel filters, the worker estimates the steady background level in each frequency bin from the 20th percentile of its power across the window. It attenuates bins close to that level using a three-frame average. Playback always uses the original memo.
- The [matcher](matcher.ts) normalises a private in-memory copy of the [Tanzil](https://tanzil.net/) reference from Tilawa 3.1.0. A new passage needs a unique exact run of at least three distinct words. Every match needs evidence beyond the four-second overlap.
- Once a passage is established, two distinct consecutive words can extend it forward within the current or next aayah of the same surah. The pair must start within 24 seconds of the previous match ending and fit only one place in that range. At least one word must have four or more letters. Exact runs take priority.
- A word can differ by one inserted, missing or substituted letter if both forms have at least four letters. If both words lose only their last letter, the matcher also accepts a pair with at least three letters left in each and eight in total.
- A partial or approximate ending prompts “Check last aayah”. If one word remains in that aayah and the decoder splits off its initial letter, the matcher can move the listening cue into a gap of at least a second after the fragments. This estimate can move the cue by up to four seconds. It cannot add an aayah. Different browsers can produce different words from the same audio, so check the ending by ear.
- A window can cut through a held vowel (madd) or a phrase the reciter resumes after a pause (waqf and ibtidaa). For an uncertain cue in the last four seconds of a window, the worker listens again across the boundary when there is room before the next suggestion. A unique exact run can recover the end of the same aayah.
- If the next aayah ends the surah and contains just two distinct words, the second listen can recover it from a matching pair beginning within four seconds of the cue. At least one heard word must have four letters. The pair must precede a gap of at least one second before another word. Check the suggested final aayah and time by ear.
- For a confidently matched final word lasting at least three seconds, the worker checks for a pause starting one second into the word. This can trim silence or include a held ending. It also checks for a sustained ending when the word reaches the window boundary. Each check looks for half a second of quieter audio within five seconds and stops before the next suggestion.
- If an exact run begins at an aayah boundary, the matcher can recover a preceding three- or four-word aayah. It needs that aayah’s first two words in order immediately before the run, within 12 seconds. The words must differ and at least one must have four letters. Check the suggested start by ear.
- Adjacent forward runs join. An exact run in the same surah can bridge up to two missed aayahs within 24 seconds. Listen across the gap if the reciter may have skipped ahead. Restarting an unfinished aayah within 24 seconds keeps the passage together even when the first words repeat earlier material. A completed aayah repeated in new audio can appear separately.
- The matcher skips phrases shared with Al-Fatihah before looking for another passage. When it recognises words from at least two different aayahs of Al-Fatihah between passages, it keeps the passages separate even if their ranges are consecutive. Silence alone does not split a passage. Approximate cues are for listening only.

## Evidence and limits

The 390 × 844 WebKit screenshots use synthetic audio and a tiny constant-output ONNX fixture. Its fixed 112:1–2 result tests delivery, playback and review. It says nothing about recognition accuracy. Run `pnpm --filter prototype test recitation-trial` for matching and recovery and `pnpm --filter prototype test:e2e recitation-trial` for the browser journeys. Run `pnpm --filter @scratch-pages/ui storybook` for [Setup](http://localhost:6006/?path=/story/quran-recitation-trial--setup), [Review](http://localhost:6006/?path=/story/quran-recitation-trial--review), [No match](http://localhost:6006/?path=/story/quran-recitation-trial--no-match) and [Interrupted](http://localhost:6006/?path=/story/quran-recitation-trial--interrupted). Storybook simulates the download and predictions.

The browser test graph repeats the suggestion in padding. It reports one valid copy only when the worker excludes the final input column from `lengths`. Decoding all rows produces a duplicate. For a live check, use the real download and the synthetic tone. Expect **No confident match** after an offline reload.

For [#254](https://github.com/usmaanalii/personal-tools/issues/254), use the [draft PR preview](../README.md#review-a-prototype-pr) on a physical iPhone. Check playback during analysis, memory after **Close memo**, lock and app switching, cancellation, low storage, removal, re-entry and VoiceOver. Compare matching privately on identical decoded samples and window boundaries, including the short tail. Agreement with the Mac alone cannot establish accuracy. Keep filenames, labels, transcripts and private results off GitHub.
