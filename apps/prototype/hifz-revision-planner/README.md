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
2. With the default reading preference, tap **Next page** to follow the passage onto page 292. Tap **Previous page** to go back. If the page fails to load, use the reference above it or tap **Retry**.
3. Tap **Close preview** or press Escape. You return to the preview button with your edits intact. Opening the preview leaves your book unchanged.
4. In **Reading results**, tap **Preview passage** beside a recommendation to see just that range highlighted. The preview uses your current reading preference. If the edition can’t show the passage, the original reference stays visible.

![The Mushaf highlights 17:89–96 on page 291 and leaves the preceding aayaat unmarked](screenshots/preview.png)

### Check a passage that crosses pages without saving

Use QUL 1405H with the printed layout. The page number identifies one assignment. The aayaat determine where its preview starts and ends.

1. Open **New page**. Enter the page and both references from one row below. Tap **Preview passage**.
2. Check page 291. Tap **Next page** on the left and check page 292. Only the listed aayaat should be shaded. Tap **Previous page** to return.
3. Close the preview. The entered references should still be there. Tap **← Today** to discard the form and repeat with the other row. Leave **Start today** untouched.

| Page | First aayah | Last aayah | Shaded on 291                        | Shaded on 292                      |
| ---- | ----------- | ---------- | ------------------------------------ | ---------------------------------- |
| 291  | `17:89`     | `17:97`    | [89–96](screenshots/preview.png)     | [97 only](screenshots/291-end.png) |
| 292  | `17:96`     | `17:103`   | [96 only](screenshots/292-start.png) | [97–103](screenshots/292-end.png)  |

A scheduled passage appears once in **To recite**, under the page number you entered. The excerpt uses the beginning and end of the entire assignment. When reviewing a screenshot of the core page, use **Add a word manually** for mistakes on the other page.

## Complete a scheduled reading

If the book can’t open, tap **Retry**. The calendar stays hidden when the saved history contains duplicate enrolments or more than one result for the same scheduled reading.

1. Open **Today** and check **To recite**. Each card shows the page, surah name, opening and closing words of the assigned passage, and due date. Passages of six words or fewer appear in full. If the Arabic text is unavailable, the card shows the passage reference. Missed readings stay listed separately.
2. Recite the passage. Tap **Add screenshot** to review your marks. If you can’t use a screenshot, tap **Can’t use a screenshot?**. For other editions, the manual controls appear directly. Enter the count or leave it blank for zero, then tap **Complete**.
3. Check the count under the scheduled date. Use **Previous week** or **Next week** to review the calendar. If saving fails, the count stays in the form. Focus moves to **Retry save** unless you moved elsewhere.

![Today shows the opening and closing words of page 291. Tomorrow lists pages 282 and 291 under Al-Isra.](screenshots/today.png)

## Show or hide a day

1. Sign in to a book with at least one page. **Today** and **Tomorrow** start open.
2. Tap either heading to hide its date and readings. You can close both and still open **This week** or **Reading results**.
3. Tap a heading again to reopen it. Collapsing a section keeps any unfinished reading in place. Reloading opens both days again.

![Today and Tomorrow collapsed with the weekly calendar and reading results still available.](screenshots/days-closed.png)

## Prepare for tomorrow

1. Sign in and scroll past **To recite** to **Tomorrow**. Check the date and the pages grouped by surah. Tomorrow’s readings stay separate from today’s count.
2. Tap an underlined page number under **Today**, **Tomorrow** or **This week**. The Mushaf shows earlier word marks for this entry. If a word has several marks, the most recent marked reading determines its underline. A count alone leaves the words unmarked. For a partial page, shading shows the assigned passage.
3. Tap **Close preview** or press Escape to return to the page number. Previewing a passage leaves the reading unmarked.

![Page 291 with earlier word marks and an unshaded background.](screenshots/day-preview.png)

![Adaptive layout with shading limited to the previously marked words.](screenshots/day-adaptive.png)

## Check a page’s progress

1. Expand **This week**. Each surah name sits above its remaining page numbers. The summary also shows the next cycle boundary when it falls in that week. Below the summary, the calendar lists pages in numerical order under the surah where each passage begins.
2. Select a page and open **All pages**. Check its stage and next reading. **Enters** gives the date a qualifying page will enter the next cycle. Open **All stages** and swipe from **Consolidation** to **1–9**. Each date marks the start of a stage.
3. Tap a page in the summary or a stage cell such as **Current** under **1–9**. The details show the next due date and all scheduled readings. A late reading shows its actual completion date beside the original due date.
4. Tap **Close page details** or press Escape to return to the same cell. Choose **Today** to see the selected page in the calendar.

![This week with page links below each surah name.](screenshots/day-groups.png)

![Today with sample pages 282, 285 and 291 under Al-Isra and page 297 under Al-Kahf](screenshots/calendar-surahs.png)

![All pages grouped under Al-Isra and Al-Kahf](screenshots/pages.png)

![All stages scrolled to 1–9 with both surah headings visible.](screenshots/progression.png)

![Page 2 showing the reading due on 21 December completed on 23 December and the next reading due on 28 December](screenshots/readings.png)

## Find a graduated passage

1. In **Today**, complete a reading in **1–9**. If your account follows a ten-day cycle, the passage stays in 1–9 until the next cycle starts. The pattern repeats as needed. Without a cycle, the passage graduates as soon as you complete the final reading.
2. Open **All pages** when the new cycle starts. All eligible passages appear under **Graduated** with their start and graduation dates. Tap **Mistake history** to check the actual reading dates.
3. With a ten-day cycle, check **Next revision** on each graduated page. Open **This week** from **Today** to see the schedule. Each page repeats every ten days from its previous due date. Reading late leaves the next date unchanged.
4. Return to **Today**. Finish any missed readings under **To recite** and check suggestions under **Reading results**.

![Page 2 under Graduated, started on 1 January 2026 and finished on 13 March, with a link to mistake history](screenshots/graduated.png)

## Record marked words

1. From manual entry, tap **Mark words**. Enter the surah, aayah and word number, for example `2:2:1`.
2. Choose **Mistake**, **Peek** or **Tashkeel**. If that word also has a historical highlight, choose its colour under **History**. Tap **Add mark**.
3. Check each aayah. **Automatic** counts consecutive marked words once. A correct word starts a gap. Choose **Join previous** to count across a gap or **Start event** to split consecutive marks.
4. Open **Edit mark** to change the category, history or grouping, or tap **Remove**. Each event uses its strongest history colour. Check the count and score before tapping **Complete**. **Manual count** clears the marks.

![Two yellow marks separated by a correct word give a count of 2 and a score of 3](screenshots/marks.png)

## Review a Tarteel screenshot

1. Under **To recite**, tap **Add screenshot** for a passage saved with the default reading preference. Choose a full PNG or JPEG under **Screenshot**. Choosing another image clears the draft marks.
2. Check the page number. If it’s unclear, tap **Use page** only if the image matches. For a different page or an unreadable image, choose another file or enter words manually.
3. Scroll the screenshot separately from the list. Tap an Arabic excerpt for the full aayah. A solid underline marks a mistake, dots mark a peek and dashes mark tashkeel. Check neighbouring words too. If the checker picked up an extra word, open **Edit mark** and tap **Remove**. You can also correct the category, set history colours or use **Add a word manually** for missed words.
4. Tap **Complete** to save the review to your private book. If saving fails, check the marks and tap **Retry save**. **Cancel review** discards the draft.

The image stays on your device. Confirming, cancelling, leaving Today or choosing another image clears the preview.

![Page 291 above the editable Arabic excerpts](screenshots/screenshot-review.png)

## Review mistakes by aayah

**Mistakes not recorded** means the reading was completed without a count. It has no score. A recorded zero still appears as **0 mistakes**.

1. Sign in and select a page number under **This week**. Check the passage and start date below the calendar, then tap **Mistake history**. An empty history means you haven’t confirmed a reading for that passage yet.
2. Compare events with sessions. Two events in one session happened during one reading. Two sessions mean you marked the same aayah in separate readings, even if you finished both on the same day.
3. Find the completion date, then check the scheduled date. Each numbered event lists its words and categories. Tarteel history can raise the score of a marked word. A background highlight alone adds no event. Manual counts appear under **Unassigned**.
4. Check the score for the aayah and the whole session. If you recorded a recitation in salah, open **After salah** to compare readings.
5. Tap **Close mistake history** or press Escape to return to the same place in **Today**.

## Record what you recited in salah

1. Open **Reading results** after a review. Scores of 3 or more show a suggestion. For other readings, expand **Salah**. You can log a passage on the day you complete the reading or the following day, even if the review was overdue.
2. Check **Preview passage**. For example, marks at `17:90:1`, `17:92:8` and `17:95:5` on the full page 291 suggest **17:89–96**. A manual count suggests the full assignment. Expand **Change passage** to edit the endpoints within your assignment or choose **Whole passage**.
3. After reciting it in prayer, tap **Recited in salah** in the preview or result. Check today’s date. Once covers all prayers that day for the same range. To correct today’s entry, tap **Undo**, adjust the range and record it again. If the connection fails, tap **Retry salah**.
4. Review **Marked words** or **Score breakdown** as needed. Completing the reading finishes it. Skipping a suggestion has no effect on the calendar, graduation or ten-day cycle.

![Page 292 with a suggested passage starting on the previous page and the Recited in salah action](screenshots/salah.png)

## Compare later readings

1. Open **This week**, select the passage and open **Mistake history** → **After salah**. **Waiting for next reading** means you have yet to complete another review.
2. Check the dates and mistake counts for the exact aayaat you recited. The comparison uses the latest review before logging and the first review afterwards. In this example, mistakes on 17:96–98 fell from three to one even though both reviews had three mistakes overall.
3. Compare the totals for fewer, unchanged and more mistakes. Logging the same passage twice between reviews counts as one comparison. These figures describe what happened afterwards and cannot establish the cause.

A manual count covers the whole assignment. Smaller portions need located marks or a recorded zero. **No comparable count** means a count, location or review order was uncertain. The book keeps the original readings and excludes that pair from the totals.

![After salah shows three mistakes falling to one across the page break](screenshots/salah-history.png)

## How the book suggests a passage

![Arabic excerpts for three marked words with different underlines for mistakes and peeks](screenshots/marked.png)

The book divides the printed lines of Quran text in the saved edition into quarters, using each line’s midpoint. It skips headings and opening decorations. Two neighbouring quarters form a half. Three show the actual span. All four cover the full assignment.

Each range includes the aayah before and after a mistake where the assignment allows it, even across pages. Overlapping ranges merge. The book flags missing context and suggests the whole assignment if it can’t locate every mark. History can raise a current mark’s score. A historical highlight alone has no effect on the score.

The [salah migration](../../../supabase/migrations/20261229143527_prototype_hifz_salah.sql) must be present before the signed-in planner loads. It links private entries to the original reading. Deleting the account removes those entries. Earlier repetition counts stay separate.
