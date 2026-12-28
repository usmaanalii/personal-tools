# Hifdh Companion

Recite from memory with a blank Mushaf. When Tilawa stops detecting forward progress, the next word appears in amber. A hint can also mean you paused for breath or the tracker lost your place. It does not establish that you made a mistake.

## Prepare a passage

1. Open **Prototypes → Hifdh Companion** while connected. Tap **Prepare offline** for the first download, about 70 MB. Keep the tab open.
2. Tap the surah name. Choose **Set passage** for a range such as Al-Ikhlas 1–4, or **Page** for a printed range such as pages 121–122. Tap **Done**.
3. Wait for **Start reciting**. The page starts blank. Use the same browser to reopen prepared QUL pages offline. Select your range again after a refresh. New pages and Quran Foundation delivery may need a connection.

<img src="screenshots/setup.png" width="250" alt="Prepare offline on the first visit">
<img src="screenshots/selection.png" width="250" alt="Set passage with Al-Ikhlas 1 to 4 selected">
<img src="screenshots/ready.png" width="250" alt="Blank page ready to start">

## Recite hands-free

1. Tap **5s** to change the delay from 1 to 60 seconds or turn automatic hints off. Tap **Done**. The setting lasts until you reload.
2. Tap **Start reciting** and allow microphone access. The green underline follows your voice. The words keep their printed positions.
3. Pause or repeat a word. One word appears after each interval without forward progress, starting from the first word if necessary. Tracking resumes as you continue. Use **Hint** for immediate help, even with automatic hints off.
4. Open the delay settings to pause the timer. Returning from a hidden tab also starts a fresh interval.

<img src="screenshots/settings.png" width="250" alt="Delay controls and automatic hints switch">
<img src="screenshots/hint.png" width="250" alt="First word revealed in amber">
<img src="screenshots/following.png" width="250" alt="Green underline following the next word">

## Practise during recitation

1. After a hint, tap **Practise** for the most recent assisted aayah. You can also keep reciting and practise later. Opening practice mutes the microphone and pauses automatic hints.
2. Read the aayah aloud. The words you needed appear in amber. Tap **Next repetition** and fill the gaps from memory.
3. Tap **Next repetition** again and recite the whole aayah from memory. Use **Show aayah** to check your recall. You decide when to advance each time.
4. Tap **Resume recitation** at any point. Your place and hints stay intact. Listening resumes with a fresh hint interval.

<img src="screenshots/practice.png" width="250" alt="First repetition with the assisted word highlighted">
<img src="screenshots/gaps.png" width="250" alt="Second repetition with a gap for the first word">
<img src="screenshots/memory.png" width="250" alt="Third repetition with the aayah hidden">

## Review assisted words

1. Tap **Finish** to stop the microphone. Each aayah shows the words you revealed automatically or manually. You can also finish without using any hints.
2. Tap **Practise** beside any assisted aayah for the same three repetitions. The microphone stays off. Tap **Back to review** to return to the list with your original highlights.
3. Tap **Recite again** to start the same passage from a blank page, or **Done** to choose another passage. Both clear the review.

<img src="screenshots/review.png" width="250" alt="Aayah 1 with its hint count, highlighted words and Practise button">

The Companion processes audio on this device and keeps no recordings or review history. [Tilawa Lab](../tilawa-lab/README.md) remains available under Technology investigations for recording, playback and experimental checks.

## Local preview

From the repository root with Node 24 and dependencies installed, run `pnpm --filter prototype build:preview`, then `pnpm --filter prototype preview --host 127.0.0.1 --port 5491`. Open [Hifdh Companion locally](http://127.0.0.1:5491/personal-tools/hifdh-companion/). Offline refresh needs a production build on localhost or HTTPS.
