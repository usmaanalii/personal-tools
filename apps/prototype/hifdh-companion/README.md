# Hifdh Companion

Recite from memory with the aayaat hidden. When you pause, the next word appears in amber after your chosen delay. A hint can also mean you paused for breath or the tracker lost your place. It does not establish that you made a mistake.

The default Mushaf is QUL 1405H. If you have a saved edition, Companion uses your choice under **Profile → Reading**.

## Prepare a passage

1. Open **Prototypes → Hifdh Companion** while connected. Tap **Prepare offline** for the first download, about 70 MB. Keep the tab open.
2. Tap the surah name. Choose **Set passage** for a range such as Al-Ikhlas 1–4, or **Page** for a printed range such as pages 121–122. Tap **Done**.
3. Wait for **Start reciting**. The page starts blank. Use the same browser to reopen prepared QUL pages offline. Select your range again after a refresh. New pages and Quran Foundation delivery may need a connection.

<img src="screenshots/setup.png" width="250" alt="Prepare offline on the first visit">
<img src="screenshots/selection.png" width="250" alt="Set passage with Al-Ikhlas 1 to 4 selected">
<img src="screenshots/ready.png" width="250" alt="Blank page ready to start">

## Recite hands-free

1. Tap the delay (initially **5s**) or **Off** to set a delay of 1 to 60 seconds. This browser remembers the delay and both **Automatic hints** and **Practise after hints** switches across sessions, including offline. If storage is unavailable, changes last for the current session. Tap **Done**.
2. Tap **Start reciting** and allow microphone access. Both bars disappear. Tap anywhere on the page to show them and tap again to hide them. The printed words stay in place.
3. Repeat a phrase within the current aayah. When Tilawa recognises it, the underline moves back and later words in that aayah disappear. Once you reach the next aayah, repeating an earlier one leaves completed aayaat visible.
4. Skip from the first aayah to the third. The page should hold at the gap. Return to the missing words, or pause for the configured delay to see one word. Each further pause of that length reveals one more word.
5. Tap the page and choose **Hint** for immediate help, even with automatic hints off. Opening the delay settings pauses the timer. Returning from a hidden tab starts a fresh interval.

Companion tells Tilawa the first and last aayaat of your selection, even when a page spans several surahs. To try it, choose **Page** and enter **604**. When you start, the decorated surah names and unnumbered basmalahs appear in their printed positions. Recite Al-Ikhlas, then the basmalah and Al-Falaq. The tracker waits at the end of Al-Ikhlas until it recognises the opening of Al-Falaq. If you need a hint here, it reveals the first word of Al-Falaq. In Al-Fatihah, the basmalah is aayah 1 and appears word by word.

### If the page stops following you

Keep reciting in order. Companion checks how closely the sounds match the expected word. If Tilawa misses part of a phrase, the page may wait for another word or two and then catch up without adding a hint to your review. If Tilawa only recognises a later aayah, the page holds so you can return to the one you missed.

With a video playing nearby, pause after aayah 1 of Al-Ikhlas. Steady background sound should let the hint timer run. Recognised recitation and sudden increases in volume restart the delay.

Companion cannot separate two voices. If the other voice is loud, tracking can stall or a hint can appear while you’re still reciting. Move closer to the microphone or turn down the other audio, then repeat the current aayah. Tap **Hint** if you need the next word.

<img src="screenshots/settings.png" width="250" alt="Delay controls and automatic hints switch">
<img src="screenshots/following.png" width="250" alt="Page 604 with Al-Ikhlas and the first aayah of Al-Falaq revealed, and the heading and basmalah of An-Nas visible">
<img src="screenshots/rewound.png" width="250" alt="The first two aayaat remain visible after repeating the first">
<img src="screenshots/skip.png" width="250" alt="The page holds at the end of aayah 1 after skipping aayah 2">
<img src="screenshots/hint.png" width="250" alt="The first word of aayah 2 appears after silence, with the controls open">

## Practise during recitation

For a shorter session, leave **Practise after hints** off (the default). You can still tap the page after a hint and choose **Practise**, or save practice for review.

For hands-free practice, tap the delay (or **Off**), turn on **Practise after hints** and tap **Done**. You can turn it off mid-session to cancel an upcoming exercise.

1. After a timed hint or a tap on **Hint**, finish reciting the aayah. Practice opens when Tilawa recognises the final word. Your place on the page and automatic hints pause. Aayaat you recite without hints continue uninterrupted.
2. Read the whole aayah aloud. The green underline follows your voice. The words you needed appear in amber. When Tilawa recognises the end, wait for **2 of 3**.
3. Recite the aayah again. The assisted words start hidden and fill in as you recite. Wait for **3 of 3** and recite from memory. The words appear as Tilawa recognises them.
4. After the third repetition, the page returns automatically with your original hints and a fresh hint interval. Continue with the next aayah. Tap **Resume recitation** to leave early.

If tracking loses your place, use **Show aayah** to check the text or **Next repetition** to advance manually. An automatic advance means the tracker reached the end of the aayah. It does not certify pronunciation.

<img src="screenshots/auto-practice.png" width="250" alt="Practise after hints enabled alongside a five-second delay">
<img src="screenshots/auto-round.png" width="250" alt="First repetition with the assisted word highlighted">
<img src="screenshots/gaps.png" width="250" alt="Second repetition with a gap for the first word">
<img src="screenshots/memory.png" width="250" alt="Third repetition revealing the opening words as you recite">

## Review assisted words

1. Tap the page to show the controls, then **Finish** to stop the microphone. The Mushaf opens at the first page where you used a hint. Amber underlines and shading mark the words you revealed automatically or manually. Each word counts once.
2. If several pages have marks, swipe right for the next marked page or left for the previous one. You can also use the arrows. Pages without hints are skipped.
3. Tap a highlighted word to practise the whole aayah. Allow microphone access if prompted. Complete all three repetitions or tap **Back to review** to leave early. The microphone stops and you return to the same page with the marks intact.
4. Tap **Recite again** to start the same passage with the aayaat hidden, or **Done** to choose another passage. Both clear the review and keep your settings.

On a phone in landscape, swipe up or down on the Mushaf or in either margin to scroll through the review. **Recite again** and **Done** are below the page.

<img src="screenshots/review.png" width="250" alt="Page 604 with the first words of Al-Ikhlas 1 and 2 highlighted for practice">
<img src="screenshots/review-practice.png" width="250" alt="Voice tracking while practising an aayah from review">

The Companion processes audio on this device and keeps no recordings or review history. [Tilawa Lab](../tilawa-lab/README.md) remains available under Technology investigations for recording, playback and experimental checks.

## Local preview

From the repository root with Node 24 and dependencies installed, run `pnpm --filter prototype build:preview`, then `pnpm --filter prototype preview --host 127.0.0.1 --port 5491`. Open [Hifdh Companion locally](http://127.0.0.1:5491/personal-tools/hifdh-companion/). Offline refresh needs a production build on localhost or HTTPS.
