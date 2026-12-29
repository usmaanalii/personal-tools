# Tilawa Lab

Recite from memory and watch the words appear in their printed positions. [Tilawa](https://tilawa.dev/) follows your place on the device. A revealed word shows where the tracker thinks you are. It does not certify correct recitation.

## Prepare the browser

From the repository root with Node 24 and dependencies installed, run `pnpm --filter prototype build:preview` and `pnpm --filter prototype preview --host 127.0.0.1 --port 4279`. Open [Tilawa Lab](http://127.0.0.1:4279/personal-tools/tilawa-lab/) or choose **Technology investigations → Tilawa Lab**. Use a production build on localhost or HTTPS for offline refresh. The development server does not install the offline worker.

1. Choose **Prepare offline** while connected. Allow about 70 MB for the runtime and models, plus space for the selected pages.
2. Tap the surah name. Choose **Set passage** for a surah and aayah range, or **Page** for printed pages. Try page 121 through 122. Leave **Through page** blank for a single page.
3. Choose **Done**. Wait for **Start reciting** to become available. The lab prepares the selected QUL pages and fonts while online. Quran Foundation delivery and account features may need a connection.
4. Bookmark the lab URL. Reopen it in the same browser offline and select a previously prepared range. If a page is unavailable, reconnect and choose **Retry**.

<img src="screenshots/select.png" width="300" alt="Choosing pages 121 through 122">
<img src="screenshots/ready.png" width="300" alt="Al-Ikhlas on a blank page with Start reciting">

## Recite from memory

1. Start with Al-Ikhlas 1–4. Tap **Start reciting**, allow microphone access and recite. The page begins blank. Words appear through the latest recognised position, with a green underline on the current word.
2. Pause or repeat a word. Revealed words stay in place. If the tracker loses your position, the underline disappears until it finds you again. The page turns as you reach the next page of your selection.
3. Tap **Hint** for one more word in amber. It stays visible when you continue.
4. Tap **Finish** to save the recording in this browser. Play it back or choose **Recite again** to clear the page for another take.

<img src="screenshots/mic.png" width="300" alt="Al-Ikhlas revealed through the first word of 112:3">
<img src="screenshots/hint.png" width="300" alt="The first word revealed as an amber hint">
<img src="screenshots/saved.png" width="300" alt="Playback, optional mistake detection and Recite again">

## Review and compare

1. Choose **Review** after saving, or open **Menu → View recordings** and choose a take. **Not checked** means automatic detection has not run. Existing reviews stay available.
2. Play to the relevant moment. Tap an aayah number to pause and mark it, or tap a word and choose **Whole word** or an enlarged letter. Try قُلْ then قُ for the dammah. Repeat the selection to undo it.
3. Optionally choose **Check mistakes**. This runs an experimental check on the full take. Use **Replay context** and choose **Agree** or **False alarm**. A repeated word can trigger a pronunciation warning and a substitution can appear as an omission.
4. To import a recording, open the passage selector and choose **Import audio**. **Free recitation** records without a printed prompt. Use **Mark at playback position** on a take without identified verses.
5. Open **Compare**, filter by passage and reopen the recording. The manual marks should remain after a refresh.

<img src="screenshots/vowels.png" width="300" alt="Choosing a dammah or sukun on an enlarged letter">
<img src="screenshots/review.png" width="300" alt="Manual marks and experimental results for an imported take">
<img src="screenshots/compare.png" width="300" alt="An Al-Ikhlas take with flag and manual review totals">

## Storage and limits

Choose **Delete** and confirm to remove an individual recording and its review. Anyone using this browser profile can access takes, even after sign-out. Clearing site data or browser eviction can remove recordings and downloaded files. Keep original files separately.

The lab and Hifdh Companion use [@tilawa/core 3.1.0](https://github.com/yazinsai/tilawa/releases/tag/v3.1.0), ONNX Runtime Web, QUL page fonts and the bundled [Tanzil](https://tanzil.net/) reference. The lab stores takes in IndexedDB. The SDK fetches model weights from Tilawa on first setup. Telemetry is disabled. See [notices](../public/tilawa-notices.txt).

The mobile examples use public [Alafasy clips from EveryAyah](https://everyayah.com/data/Alafasy_128kbps/) through a simulated microphone and an edited file omitting 112:2. Multiple flags can describe the same event. Check tracking and microphone performance on your own device.
