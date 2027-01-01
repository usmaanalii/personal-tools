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
