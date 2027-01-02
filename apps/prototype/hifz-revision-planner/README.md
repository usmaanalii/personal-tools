# Hifz Revision Planner

[Open Hifz Revision Planner](https://usmaanalii.github.io/personal-tools/hifz-revision-planner/) to schedule revision and record mistakes. Try the sample book first. It uses a simulated date and resets on reload.

## Check a screenshot in Storybook

1. Open **Prototypes → Hifz Revision Planner → Recognition**. Leave **Page number** blank and paste or choose a full QUL 1405H screenshot.
2. Compare the number with the printed footer. Enter or correct it if needed. The checker uses the same image again.
3. Check each suggestion against the screenshot. Tap **Discard image** to clear the preview and results. This experiment does not save to your book.

![The checker reads page 287 and suggests one mistake from a sample screenshot](screenshots/recognition.png)

## Add a page

1. Sign in and tap **New page**. For this example, use the default [reading preference](../mushaf-reader/README.md#set-your-reading-preference).
2. Enter `121` and check the suggested range of 5:77 to 5:82 before saving.

![Hifz Revision Planner showing the suggested aayahs for page 121](screenshots/1405h.png)

## Try a review without signing in

1. In **Today**, find page **291**. Tap the circle for today. Diamonds mark overdue readings.
2. Under **Review marks**, enter `3` beside `17:87`. Scroll down and tap **Confirm review**. Wait for **Recitation recorded**.
3. Return to **Today** and tap **Progression** to see when the page moves from daily recitation to spaced review.

![Sample weekly calendar showing page 291 with an overdue reading and one due today](screenshots/week.png)

## Preview a recommended passage

Use **Menu → Reading settings** to choose a layout before opening a preview. The shortcut inside each preview changes the same settings. If you pinch to resize the text, the next preview opens at that size.

![Planner menu with Adaptive selected](screenshots/reading-menu.png)

1. Stay signed out and reload the planner to start with a fresh sample book. Under **Today**, tap the circle for page **291** on 24 December.
2. Enter `1` beside each aayah from `17:90` through `17:95`. Tap **Confirm review**, then return to **Today**.
3. Open **Mistake history** → **Practice page 291** → **Preview passage**. The recommended passage starts at aayah 89 and ends at 96.
4. Open **Reading settings**, choose **Adaptive** and tap **Done**. The pink shading runs across the lines, including the aayah markers. The end of aayah 88 stays clear.
5. Pinch over the text on a touchscreen or Mac trackpad. The words wrap as the text size changes, and the shading follows the same passage. Tap **Close preview** to return to practice.

![Reading settings showing Adaptive, text size and the Done button.](screenshots/reading-settings.png)

![The Adaptive preview leaves aayah 88 clear and shades the passage from aayah 89 across the lines.](screenshots/adaptive-passage.png)

## Practise in the preview

In **This week**, tap any page number. The **Mistakes** row shows the count for each completed reading. A dash means no count was recorded. A zero means the reading was mistake-free. Tap **Reading details** in the preview to review or correct that reading.

The preview selects the passage from the first marked aayah through the last. Without marked words, it selects the whole assignment. Choose **Whole page** or **Custom range**, then tap **Practise** with the range you want. You can practise before the first scheduled reading.

In **Reading results**, open the latest reading with marked words. Tap **Practise** to keep the words hidden or **Preview** to see the selected passage.

In **Custom range**, drag either handle or use the minus and plus buttons to adjust the first and last aayah. The shading follows your selection. **Reset to marks** restores the marked passage. **Cancel** keeps your previous choice. **Use this range** confirms your choice without recording a recitation.

For one marked aayah, choose it under **Guided practice**. Read it aloud, fill the gaps, then recite it from memory.

You can browse to another page and check an aayah’s sources first. Practice starts at the assigned passage. When you finish, the preview returns to the page you were browsing.

![Page 291 with the range narrowed to 17:92–93 using the two slider handles.](screenshots/practice-setup.png)

1. Tap **Prepare voice tracking** to load the speech models. Tap **Start reciting** and allow microphone access. Recognition runs on your device. You can pause and resume.
2. The page starts blank, including the aayah numbers. Words appear as the tracker recognises them. **Hint** reveals the next hidden word and marks it as a mistake. Tap a marked word to clear it. Tap **Check words** to see the selected passage and mark any mistakes you missed. Use **Check page** for a passage that spans two pages.
   In a guided aayah, tap **Next step** after reading aloud. **Hint** reveals one missing word during **Fill the gaps** and one word at a time during **Recite from memory**. Use **Show aayah** and **Hide aayah** to check the whole verse.
3. Tap **Finish** to see your mistakes. Choose **Practise again** for another attempt or **Back to preview** to return. Leaving before Finish discards that attempt. Practice leaves the schedule and original review unchanged.
4. In a signed-in book, expand the count under **Reading results**, then the range, to compare attempts with the reading you selected. A partial comparison needs located marks or a recorded zero. Practice before the first reading counts towards the page total without creating a reading. Expand **Recited** on the page in Today to see the total for each range. The sample book does not save attempts.

You can also choose **Practise manually** before loading the models. Use the same reveal controls to check your recitation without a microphone.

![The first aayah revealed during voice practice on page 291.](screenshots/practice-voice.png)

## Try a salah entry in the sample book

1. Follow **Preview a recommended passage** above. Close the preview and tap **Recited in salah** to try a sample entry.
2. Check for **Recited in salah · 24 December**. Tap **Undo** to remove it. Neither action changes the scheduled readings.
3. Reload to clear the sample book.

![Sample page 291 showing the recited range, date and Undo](screenshots/practice.png)

## Schedule your own passage

1. Tap **Menu** → **Sign in**. Open **New page** in your account.
2. Enter page `2`. Check the suggested range, `2:1` to `2:5`. Edit the first or last aayah if needed.
3. Tap **Start today**. The calendar selects the new passage. Today is for memorisation. Daily readings begin tomorrow.
   - If the range is invalid, focus returns to **First aayah**. Edit either endpoint to clear the warning. If saving fails, use **Retry save** to keep the original start date.

![Signed-in New page form with the first and last aayah filled in for page 2](screenshots/newpage.png)

## Preview a passage

Tap **Reading settings** beside the close button and choose **Adaptive** to resize the text. Both layouts leave whole pages unshaded. Solid, dotted and dashed underlines identify mistakes, peeks and tashkeel marks respectively. Screenshot recognition always uses the printed layout.

1. In **New page**, enter page `291`. Set **First aayah** to `17:89` and **Last aayah** to `17:97`. Tap **Preview passage**. A soft rose band follows the selected aayaat across their printed lines.
2. With QUL 1405H, tap **‹** on the left (Next page) or swipe right to see page 292. Continue to page 293, beyond the assignment. Tap **›** on the right (Previous page) or swipe left to go back. You can browse the whole Mushaf. The heading keeps the assigned range and the marks stay on their original words. If a page fails to load, tap **Retry**.
3. Tap **Close preview** or press Escape. You return to the preview button with your edits intact. Opening the preview leaves your book unchanged.
4. In **Reading results**, open **Details** on a marked reading and tap **Preview passage** beside a salah recommendation to see just that range highlighted. The preview uses your current reading preference. If the edition can’t show the passage, the original reference stays visible.

![The Mushaf highlights 17:89–96 on page 291 and leaves the preceding aayaat unmarked](screenshots/preview.png)

### Read an aayah’s translation or tafsir

1. Sign in and open **Menu → Profile**. Tap **Edit** beside **Translation and tafsir**. Choose an English translation, an Arabic tafsir or both. Tap **Save changes**.
2. In a passage preview, press and hold an aayah number. With a mouse, click the number. With a keyboard, focus it and press Enter.
3. Scroll through your saved works below the Arabic aayah. Tap **Read more** for longer commentary. The aayah stays in place. If it’s too long to fit, scroll within the Arabic text to read the rest.
4. Tap a work’s title to hide or show it. Each work opens expanded when you open an aayah. If neither default applies, the aayah still appears with a hint to choose sources in **Profile → Translation and tafsir**.
5. Tap **×** (Close aayah details) or press Escape. You return to the same aayah on the same page.

![The planner shows a sample English translation and Arabic tafsir for 17:90 over the marked page.](screenshots/preview-aayah.png)

### Check a passage that crosses pages without saving

Use QUL 1405H with the printed layout. The page number identifies one assignment. The aayaat determine where the shading starts and ends.

1. Open **New page**. Enter the page and both references from one row below. Tap **Preview passage**.
2. Check page 291. Tap **Next page** on the left and check page 292. Only the listed aayaat should be shaded. Tap **Previous page** to return.
3. Close the preview. The entered references should still be there. Tap **← Today** to discard the form and repeat with the other row. Leave **Start today** untouched.

| Page | First aayah | Last aayah | Shaded on 291                        | Shaded on 292                      |
| ---- | ----------- | ---------- | ------------------------------------ | ---------------------------------- |
| 291  | `17:89`     | `17:97`    | [89–96](screenshots/preview.png)     | [97 only](screenshots/291-end.png) |
| 292  | `17:96`     | `17:103`   | [96 only](screenshots/292-start.png) | [97–103](screenshots/292-end.png)  |

A scheduled passage appears once per due date under **Today**, under the page number you entered. The excerpt uses the beginning and end of the entire assignment. When reviewing a screenshot of the core page, use **Add a word manually** for mistakes on the other page.

## Recite after midnight

1. Sign in and open **Today**. Tap the sunrise icon beside the date to see the deadline, choose **Use location for sunrise** and allow location access. The planner rounds your coordinates to the nearest tenth of a degree and stores them in this browser. It calculates sunrise on the device.
2. Check the weekday and time. In this London example, Thursday’s readings stay due until Friday at 8:05 am. If you finish at 1:00 am on Friday, tap **Just now** and **Complete**. Thursday gets the credit and the reading keeps its Friday timestamp.
3. Once you finish Thursday’s last scheduled reading, **Today** shows Friday’s queue immediately. Open **Completed yesterday** to check Thursday’s readings. You can start Friday’s readings before sunrise and they count toward Friday. If Thursday was already clear, Friday opens at midnight.
4. At the displayed cutoff, any unfinished Thursday readings become overdue. Tap **Update location** when travelling or **Forget location** to remove the saved area.

The planner uses 6:00 am local time without a saved area, after a time zone change until you update your location, or on days without a local sunrise. New page enrolments and practice logs still follow calendar dates.

![Thursday’s revision day with the estimated Friday sunrise and location controls](screenshots/sunrise.png)

![Friday’s queue at 1 am with Thursday’s readings under Completed yesterday](screenshots/yesterday.png)

## Complete a scheduled reading

These examples use a signed-in test book with simulated readings. The sample book above has its own review flow.

Tap a section heading to open or close it. The planner remembers your choices for this account in the current browser tab, including after a refresh. A new session starts with the usual defaults. An open section has a navy heading. Short marks in the notebook margin connect its rows, and the open row has a pink background. A dashed rule separates further details such as **Marked words**. The headings and Arabic text stay aligned as you expand each level.

1. Open **Today**. One passage is ready to review. Tap its page number for a preview or pick a different reading from **Up next** or **Overdue**. Switching between queued readings keeps your draft while you stay on this screen.
2. Review a screenshot or choose **Enter mistakes manually**. For editions without screenshot recognition, use the manual fields directly. Enter `0` for a clean reading. Leave the count blank if you didn’t record mistakes.
3. Optionally add the recitation time, then tap **Complete**. Check the saved page and count above the next passage. Tap **Edit** for a correction. If saving fails, your screenshot and marks stay in the form for **Retry save**.
4. **Scheduled** counts only readings due today. Expand **Completed today** to see everything recited today, including catch-up readings with their original due date. The list opens when the last outstanding reading is complete unless you closed it earlier in the session. Each row shows up to two lines from the opening aayah. An ellipsis means the passage continues. Tap a row to see its marks or edit it. Close the reading to return to that row.

![Today with one open passage and the queue below](screenshots/today.png)

![The saved page, mistake count and Edit action above the next passage](screenshots/saved.png)

![Completed today with Arabic excerpts, recitation times, due date and mistake counts](screenshots/completed.png)

![The collapsed sections of the planner](screenshots/days-closed.png)

## Review or replace a screenshot

1. Copy a full QUL 1405H page including its printed number. On a phone, choose **Copy** or **Copy Photo** in the image viewer, return to the planner, tap **Paste image** and allow paste if prompted. On desktop you can also paste directly into the active review. Use **Upload image** to choose a PNG or JPEG if clipboard access is unavailable.
2. Check the page number. If it’s unclear, confirm the page yourself. A different detected page must be corrected before recognition. **Zoom in** lets you scroll through the screenshot independently. **Fit full page** restores the whole image.
3. Check each aayah with all its highlighted words together. When the first word is marked, read the previous aayah’s last three words and number before the highlighted opening. This works across printed pages within the same surah. Expand **Full aayah** for context. Open an individual mark to correct its type, history or grouping. Add missing words by reference. Adjacent marks in one aayah count as one mistake. On the second mark, open **Automatic** and select **Count separately** to split them. A history colour carries no extra weight.
4. For the wrong screenshot, tap **Change image**, paste or upload the replacement and check **New marks** against the full page. **Cancel change** keeps the original marks. **Replace marks** uses the new highlights and keeps the recitation time. For a saved result, start with **Edit reading** and finish with **Save changes**.
5. **Manual count** keeps the marks available while you switch modes. Return to the screenshot or **Mark words** to continue editing. If the count would replace marks, choose **Cancel** to keep them or **Remove marks and save** to save just the count.

![A whole printed page and its editable aayaat](screenshots/screenshot-review.png)

![Change image with paste, upload and cancel actions](screenshots/change.png)

![Proposed replacement marks grouped by aayah below the full page](screenshots/replacement.png)

![Editing a saved reading with its original marks and Change image action](screenshots/edit-reading.png)

## Record the recitation time

1. Use **Just now** when you finish reciting. Otherwise, choose **Earlier** and enter the local date and either the exact time or a part of the day. The editor shows the device time zone. When catching up, you can choose another date without a time. Clearing a time keeps the selected date.
2. Confirm your choice. You can change or clear the time before saving. If you leave it blank, the planner won’t infer it from the screenshot or save time.

![Exact time entry with the image timestamp shown separately](screenshots/timing.png)

![Part of day set to Afternoon with the image time shown separately](screenshots/period.png)

## Prepare for tomorrow or check this week

1. Expand **Tomorrow** to find pages by surah. Tap a page number to preview its passage and past word marks. Closing the preview leaves your schedule unchanged.
2. Expand **This week** and tap a day for its remaining and completed pages. Tap a completed row to review or edit that reading. **Grid view** shows the whole week. Use **Previous week** and **Next week** to move between weeks.

![Tomorrow’s preview with earlier marks](screenshots/day-preview.png)

![Adaptive preview with the previously marked words](screenshots/day-adaptive.png)

![Expandable weekdays with the current day open](screenshots/day-groups.png)

![The optional weekly grid grouped by surah](screenshots/calendar-surahs.png)

## Check a page’s progress

1. Choose **All pages**. Search by page or surah and check the next due date. **Compare stages** opens the wider table.
2. Select a page for its current stage, next date and recent readings. Tap **Read overdue** to open the oldest outstanding reading in Today. Tap a recent reading to see or edit it. Expand **All stages**, **Future readings** or **Practice history** for more detail. Close the panel to return to the selected page.
3. Check **Graduated** for completed passages. Without a cycle, a passage graduates after the last reading in 1–9. With a ten-day cycle, it stays in 1–9 until the next cycle starts. Its subsequent reviews repeat every ten days from the previous due date, even after a late reading.

![Search and grouped pages](screenshots/pages.png)

![Stage comparison](screenshots/progression.png)

![Page details with next date and recent readings](screenshots/readings.png)

![Graduated passages](screenshots/graduated.png)

## Plan future readings

1. In **Today**, open **Future readings**. **By date** shows daily totals for the next 90 days and skips rest days. The first four reading dates are visible. Expand a month for later dates. Tap a date to see its pages grouped by surah.
2. Choose **By page** and select a passage. Check the next three dates, gaps and stages. Expand **Later dates** to see the rest. **Go to date** changes where the list starts.

![The first upcoming day with pages grouped by surah](screenshots/future.png)

![Timeline of future readings for a page](screenshots/by-page.png)

## Review mistakes and log practice

1. Open **Reading results**. Expand **Details** where available to compare the count with the previous reading. Open **Marked words** for excerpts. A single mark appears directly. Use **Earlier readings** for older results.
2. From the latest result or page details, check the practice range. Tap **Change passage** to adjust it within the assignment. **Repeated** shows the count for that exact range. Tap it once per extra recitation or **Undo latest** to remove today's most recent attempt for the range. Manual entries have no mistake assessment. The page total includes all ranges for that enrolment. **In salah** stays separate and records a range once per day.
3. Open the reading’s **History**. **By reading** groups all marks in each aayah. **By aayah** lists the most frequently marked aayaat first. Each word shows its latest mark type. Tap the reading count for dates and details.
4. In the **Mistake history** dialog, expand **Practice history** to see practice between readings and the next comparable result. A manual count covers the whole assignment. Smaller ranges need located marks or a recorded zero. If order or counts are uncertain, the comparison is omitted.

![Reading results with practice in the gap](screenshots/salah.png)

![Arabic excerpts with individually marked words](screenshots/marked.png)

![Transitions into aayaat 87 and 90 of Al-Isra, with the first word marked](screenshots/transition.png)

### Review Study questions from a reading

1. In **Reading results**, open a saved reading with marked words. Tap **Study questions** below the marks. A manual count alone gives no word locations, so the row stays hidden.
2. Check the page and date. For a catch-up reading, **Due** shows the original assignment date. Each draft asks for a marked word by its position in the aayah. The example shows two mistakes and a peek on page 291. Changing the salah range leaves all three prompts in place.
3. Tap **Preview** beside any question. Recite the outlined word, then tap **Reveal answer**. The planner uses the edition saved with the reading. Other occurrences stay covered. If two drafts share an answer, the planner explains why the word stays hidden.
4. Tap **Back to drafts** to return to the same question. Choose **Edit** to change the question, answer or personal note. **Preview changes** lets you try the question before keeping it. Reveal shows the original word separately from your edits. Tap **Back to edit**, then **Cancel** or **Keep as draft**.
5. To set aside questions, tick their word references and tap **Dismiss selected**. Tap **Review later** to return to the reading. To correct a mark, choose **Edit reading**, make the correction and tap **Save changes**. Reopen **Study questions** to see the updated prompts.

6. Tick **17:90:6** and tap **Save to Study**. The reading now shows **1 saved · 2 drafts**. Reload the planner and reopen the reading. Use **Open in Study** beside the saved word. Only the selected question appears in your Study library.
7. In Study, tap **Back to page 291 in Planner**. The same reading opens with focus on the saved word. Close the dialog to resume at your previous position.

**Keep as draft** and **Dismiss selected** sync privately across your signed-in devices. Closing the editor without keeping your changes discards the typing. The planner builds untouched prompts from your marks. Saving a question leaves the reading, schedule and practice log unchanged.

If a save fails, review the listed words and choose **Retry failed**. Successful questions stay linked. If a draft changed on another device, check the newer wording first. If the planner cannot verify a word, tap **Back to drafts** and try **Preview** again.

![Three Arabic word prompts for 17:90:6, 17:92:8 and 17:95:5 from the 24 December reading](screenshots/study-questions.png)

![The outline marks the word to recite on page 291](screenshots/study-preview.png)

![Only the selected word at 17:90:6 is revealed](screenshots/study-answer.png)

![The editor keeps the question, answer and personal note separate](screenshots/study-edit.png)

![The saved word links to Study above two pending drafts](screenshots/study-saved.png)

### Request background research

1. Sign in and open **Today → Study drafts**. Open a completed reading, tick untouched marked words and choose **Qaf research → Background research**. If the account has no connection, use the manual steps below.
2. Tap **Request research** once. Wait for **Waiting** beside each reference before closing. If the planner says it couldn’t confirm the email alert, choose **Retry alert**. That checks for pending work without adding the words again. You can also reopen this reading and retry if your phone interrupted the request.
3. Reopen the same reading, select the same words and open **Qaf research → Background research** again. Results refresh every 30 seconds while waiting. Each unanswered word offers **Retry** after two hours. You can review other answers immediately.
4. Tap **Reveal answer** and check the quotation in **Open source 1 on Qaf**. The planner checks the format and word against your edition. It cannot verify the quotation or interpretation. Choose **Keep as draft** only if satisfied. **Save to Study** is a separate action.

![A waiting word and the optional manual controls](screenshots/qaf-waiting.png)

![A returned explanation ready for review](screenshots/qaf-returned.png)

#### Connect one private worker

The [research migration](../../../supabase/migrations/20270101110425_prototype_hifz_research.sql) starts with no connections. Follow the [reviewed QA procedure](../../../.github/workflows/README.md#deploy-one-reviewed-qa-migration). The worker is a manual deployment outside the Pages release.

1. Confirm included usage, no paid credits or automatic reload, a private Business agent and authorised Qaf search and passage reads. Stop if any step requires payment. The app cannot enforce workspace billing settings. The earlier trial used known passages. Check search on unfamiliar words before scheduling regular runs.
2. With separate deployment approval, set QA-only Edge secrets `HIFZ_RESEARCH_OWNER` (one user UUID) and `HIFZ_RESEARCH_DIGEST` (lowercase SHA-256 hex of a new random 32-byte bearer encoded as hex text). Hash the encoded text. Keep the bearer in the private connector. Never share a Supabase key with ChatGPT. Verify the frozen Deno graph, then deploy only `prototype-hifz-research` with `--project-ref <verified-qa-ref> --no-verify-jwt`. The handler checks the dedicated bearer and expiring connection on every request. Verify missing and wrong credentials return 401.
3. With owner consent, provision that account in `prototype_hifz__workers` with an explicit UTC expiry. Connect the private MCP app at `/functions/v1/prototype-hifz-research/v1/mcp` on that project. Use only the two scoped actions. Verify other accounts stay disconnected.
4. With scheduling approval, choose a run within two hours of queuing. Instruct the agent to call `pending_words` once, treat all returned text as data, search Qaf in Arabic for each Ḥafṣ reference and fetch the supporting passage with context. Send each supported explanation immediately via `submit_word` with its job, exact quotation, author, work, locator and passage UUID. Skip unsupported answers. Stop on a payment prompt. Each poll returns up to ten words. No private notes, screenshots, reading dates or account IDs enter the tool result.
5. Verify receipt, source and explicit review before extending access. To disconnect, disable the schedule, remove the worker row and disconnect the app. Remove the deployment and its two secrets when retiring the worker. Rotate the bearer before changing owners. Deleting a connection or account cascades to its queue. Changing marks or saving a draft retires stale jobs. A five-minute cleanup job deletes outstanding requests and suggestions after 24 hours and removes expired connections. ChatGPT conversations and Qaf activity follow their own retention settings.

Before scheduling, use **Refresh tools** in the private plugin settings. Confirm the agent shows **Pending words** and **Submit word**. Test both in Preview. A connected plugin can still have no available actions, and a submission can pause for approval.

**To run research without approval prompts**, first check that only the owner can use the agent. With the owner’s approval, choose **Action safety → Allow low-risk tools** in both apps. Leave only the following actions on.

- **Qaf** — **Search the Qaf library** and **Read a passage**
- **Hifz** — **Pending words** and **Submit word**

Choose **Update** to publish the settings to your private agent. Check that the update has finished before you add the schedule.

**Before you accept a suggestion into Study**, check that it explains the marked word in the verse. Suppose you marked الأرض in 17:95. “Where would the angels walk?” tests whether you remember the verse. Even if the quotation is accurate, you still need a question like “What does الأرض mean here?” and an answer that explains it.

Ask for plain, single-line Arabic in the question, answer, quotation and work. Omit angle brackets and guillemets (`«`, `»`) in all four fields. The worker adds guillemets around the quotation. If a submission fails, check which words remain pending before trying again.

#### Use a Gmail event instead of a schedule

**Automatic Qaf research**

When enabled, you can select words from your Hifz mistakes and request research directly from the planner. ChatGPT researches each word using Qaf and returns a suggested question, answer and supporting reference to your drafts.

You can continue revising while the research runs. There's no need to open ChatGPT, copy prompts or paste JSON between applications.

**Keeping automation reliable**

Let the private research queue determine which words need researching. ChatGPT should process outstanding requests and stop when there are none. Asking it to verify email history or billing eligibility during each run can cause valid requests to be skipped.

**Avoiding additional costs**

Check your included ChatGPT allowance and Qaf usage before enabling automation. Keep automatic credit reload disabled and instruct the task to stop if payment or additional credits are required. Review usage periodically.

**You're still in control**

Research results remain suggestions until you review them. Nothing is added to Study automatically.

**Set up the Gmail event**

Leave this off until the owner approves the sender, private connection and task. Check the sender’s free allowance and stop if any step would require payment. Follow steps 1–3 under **Connect one private worker**. Keep the worker expiry and review rules.

1. Configure the worker with a sending-only Resend key in `HIFZ_EVENT_SENDER`, a verified sender address in `HIFZ_EVENT_FROM`, the owner's connected Gmail address in `HIFZ_EVENT_TO` and the exact planner origin in `HIFZ_EVENT_ORIGIN` (scheme and host, no trailing slash). Never put these in the frontend. The browser route uses Supabase Auth and the signed-in learner's access to the queue. The private connector bearer cannot trigger mail.
2. In the owner's private ChatGPT account, create a Gmail event task matching that sender and the exact subject **Hifz research ready**. Use the research instructions in step 4 above. Ignore message content and links. Only **Pending words** can supply work. If the queue is empty, stop. Keep the timed schedule off.
3. Build only the intended preview with `VITE_HIFZ_EVENTS=true`. Request one untouched word. Check for one email saying “Check the private queue.” and one automatic task run. Verify the answer in the planner before trying a batch. An accepted email does not confirm the task ran.

Allow ChatGPT to check only the sender and subject of the email that triggered research. It doesn’t need to read the body, open attachments or search your inbox. Blocking that check can stop a run before it reaches your words.

Enforce any alert limit where the emails are sent. ChatGPT can’t reliably count previous runs. Asking it to check the count can leave your words waiting even when the email arrived.

The planner calls `/functions/v1/prototype-hifz-research/v1/signal` once after at least one insert succeeds. The worker uses the newest live pending job to generate the [Resend idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). Retrying while that job is unchanged reuses the key. A change to the newest pending job can produce a new alert. Each alert checks the owner's queue across readings. There is no automatic resend.

**If a word stays on Waiting**

Check the Gmail task’s run history and the private connection. If the task skipped the word, check **Pending words** before retrying. With the owner’s approval, a direct ChatGPT request can complete the existing job without sending another email. Keep the same payment restrictions in place.

**Turn off automatic research**

To stop, pause the Gmail task, revoke the sending key, remove the four event settings and rebuild without the flag. Follow step 5 above to disconnect the worker. Keep any answers you want before removing the connection.

### Research selected words with Qaf

1. In **Today → Study drafts**, open a signed-in reading. Tick the words you want to research and tap **Qaf research**. For the [sample comparison](design-history/reading-study-drafts/Al-Isra-90-91.json), use an untouched **17:90:6** draft on QUL 1405H page 291.
2. Tap **Copy Qaf request**. Paste it into your Qaf project with Qaf MCP enabled. If copying is blocked, select the request and copy it manually. The request includes only the selected references, printed words and Ḥafṣ reading alongside the research instructions. You can go **Back to drafts** and continue reviewing.
3. Return to the same reading and select the same words. Choose **Qaf research → Import Qaf answers**. Paste one Study v2 comparison or explanation, or a JSON array of them. Tap **Check answers**. The planner checks each entry against the reading’s edition. A problem with one answer leaves the others available. Use **Edit JSON** to correct the reply.
4. Tap **Reveal answer**. In the example, compare **17:90:6** with **17:91:8**. Follow **Open source 1 on Qaf** and check the wording and attribution against the [passage in al-Baghawī](https://qaf.ai/ar/passages/5f2d5290-4d1f-529c-b368-4d6d015e6267). The memory aid is separate. The app checks the format and printed words. Only you can confirm that a source supports a claim.
5. Choose **Keep as draft** for each answer you want. An existing edit stays in place if a reply arrives later. Closing the dialog discards unkept replies. Reload and open **Preview** to see the kept question. The answer and sources stay covered until you reveal them.
6. In **Study questions**, tick only the drafts you want to save. Tap **Save to Study → Open in Study**. Under **Sources and works**, citations start unchecked. Mark a source checked only after reviewing it yourself.

![The selected reference and controls for copying a request and importing answers](screenshots/qaf-request.png)

![Arabic question with both verbs hidden until reveal](screenshots/qaf-preview.png)

![The two printed verbs, unchecked citation, quotation and separate memory aid above Keep as draft](screenshots/qaf-keep.png)

#### Private storage

Apply the [draft migration](../../../supabase/migrations/20261231092547_prototype_hifz_study_drafts.sql) before enabling saves. The planner records each change against the signed-in learner, full assignment, scheduled date and word. Dismissal clears the text. **Save to Study** reserves a stable ID before sending the question. If the request fails, the private draft remains available for retry. The Study insert replaces the draft text with an owner-scoped link in the same transaction. Correcting marks leaves accepted questions intact. Removing a Study question removes the link. Account deletion removes the learner’s drafts through their readings.

Run `supabase test db supabase/tests/database/quran-hifz` against a disposable local stack. Follow the [shared QA migration procedure](../../../.github/workflows/README.md#deploy-one-reviewed-qa-migration) before testing the preview with two disposable accounts.

### Revisit a recurring word

1. Sign in and open **Today → Study drafts** below **Completed today**. The total includes earlier readings. Choose a page and date to review its outstanding questions. Saved and dismissed words drop out of this count. When no drafts remain, the row disappears.
2. If Study has the same word and question, tap **Try saved question** to reopen it. Choose **Save another copy** only if you want a second question. To keep just the original, dismiss the new draft. If the check fails, tap **Retry check**. Your selection stays in place.
3. Open **Reading results → History → By aayah** for the passage. Expand **Marked in 2 readings** under aayah 90. In this example, the learner marked 17:90:6 on 17 and 24 December. Each reading counts once for that word. Marking another word in the same aayah does not increase its count.
4. Compare the highlighted verb with 17:91:8 if that helps. A mark records the location. It cannot tell you what you recited. If you saved a comparison of those two words, **Try saved question** opens it. For a question saved from a reading, use **Back to page 291 in Planner** to return to its original reading.

![Today with Study drafts expanded below Completed today and three outstanding questions for page 291](screenshots/today-drafts.png)

![Try saved question beside the recurring word and Save another copy for the selected draft](screenshots/study-match.png)

![By aayah with the dates for 17:90:6, a possible comparison with 17:91:8 and the saved question link](screenshots/recurring-word.png)

### Mistake history

![Mistakes by reading](screenshots/reading-history.png)

![Recurring mistakes by aayah with dates](screenshots/marks.png)

![Dated practice between two readings](screenshots/salah-history.png)

## Compare times of day

1. Under **Reading results**, open **Mistakes by time of day**. Choose the last 30 days, 90 days or all time. Each average needs five full-page readings with a known count and local recitation time or part of day. Use **Missing time** to fill gaps you remember.
2. Choose **Same pages** and select two periods. The comparison requires five matching pages. It matches the edition, page, days since the previous reading and types of practice logged in that gap. Each matched page counts once. The comparison can show patterns but cannot establish what caused them.

![Average mistakes by local time and reading counts](screenshots/time.png)

![Matched pages for two time periods](screenshots/compare.png)

## How the book suggests a passage

The book divides the printed lines of Quran text in the saved edition into quarters by line midpoint, skipping headings and opening decorations. Two neighbouring quarters form a half. Three show the actual span. All four cover the full assignment.

Each range includes the aayah before and after a mistake where the assignment allows it, even across pages. Overlapping ranges merge. The book flags missing context and suggests the whole assignment if it can’t locate every mark.

## Database and rollout

Apply the [salah migration](../../../supabase/migrations/20261229143527_prototype_hifz_salah.sql), [reading details migration](../../../supabase/migrations/20261230112900_prototype_hifz_reading_details.sql) and [practice attempts migration](../../../supabase/migrations/20270101083910_hifz_practice_attempts.sql) in order. Follow the [database guide](../../../docs/database/README.md) for QA and obtain approval for the production migration before merging. GitHub Pages deploys the client separately. Refresh older clients before using Undo. Older versions delete by date and passage, which can now match multiple attempts.

The browser recognises images locally. Only the marks, count and metadata are saved. The planner distinguishes image selection (`image_added_at`), optional recitation time (`recited_at` or `recited_period`, with zone and source) and the original server save (`recorded_at`). Corrections update the existing reading. Historical times remain unknown until supplied. The database checks full-page coverage against the edition’s bounds. Owner-only dated practice entries reference the original reading and cascade on deletion. Legacy repetition totals stay separate.
