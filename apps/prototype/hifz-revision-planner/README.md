# Hifz Revision Planner

[Open Hifz Revision Planner](https://usmaanalii.github.io/personal-tools/hifz-revision-planner/) to schedule revision and record mistakes. Try the sample book first. It uses a simulated date and resets on reload.

## Try a reading when nothing is due

1. [Open the page 291 simulation](https://usmaanalii.github.io/personal-tools/hifz-revision-planner/?simulate=291). Check that the heading says **Simulation**. You can stay signed in.
2. Tap **Add screenshot**, then **Use sample screenshot**. The sample shows page 291 and opens directly in review.
3. Check for three marks. Tap an Arabic excerpt to expand the aayah. Choose **Complete**, then **Preview passage** under **Reading results**.
4. Tap **Log repetition**. The counter advances to one of three. **Reset simulation** or a reload clears the sample. **Exit simulation** returns to your book.

![Simulation with the option to use a sample screenshot on page 291](screenshots/simulation.png)

## Try the start of a ten-day cycle

1. [Open the cycle simulation](https://usmaanalii.github.io/personal-tools/hifz-revision-planner/?simulate=cycle). You can stay signed in. The simulation uses sample readings and never opens your ledger.
2. On **Tue 29 Dec**, check that pages 297 and 301 show **1–9 · Enters Wed 30 Dec**. Tap a page to see its readings, then close the details.
3. Tap **Wed 30 Dec**. Both pages move to **Graduated**. Page 297 is due on **Mon 4 Jan** and page 301 on **Wed 6 Jan**. The next cycle starts on **Sat 9 Jan**. Tap **Mistake history** on either page to see its sample sessions.
4. Tap **Mon 4 Jan**. Only page 297 is due. Tap **Add screenshot**, then **Use sample screenshot**. Check for two marks and tap **Complete**.
5. Under **Graduated**, page 297 now shows **Next revision · Thu 14 Jan**. Page 301 stays on **Wed 6 Jan**.
6. Tap **Reset simulation** to try again. Switching dates or reloading also clears the sample reading. **Exit simulation** returns to the planner.

![Pages 297 and 301 waiting in stage 1–9 on 29 December](screenshots/cycle-before.png)
![Graduated pages 297 and 301 show their next revisions on 4 and 6 January](screenshots/cycle-after.png)
![Page 297 due on 4 January with the Add screenshot button](screenshots/cycle-due.png)
![One reading complete and the next revision for page 297 on 14 January](screenshots/cycle-complete.png)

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

## Practise a difficult page

1. In the sample book, select **291** and tap **Mistake history**. Three or more mistakes in today’s review trigger **Practice due**.
2. Tap **Practice page 291**. Use **Preview passage** to check the aayaat. Close the preview, recite the passage and tap **Log repetition** each time.
3. After three repetitions, return to **Mistake history** to see **Practice complete**.

![Mistake history showing three mistakes on aayah 17:87 and the practice button](screenshots/practice.png)

## Schedule your own passage

1. Tap **Menu** → **Sign in**. Open **New page** in your account.
2. Enter page `2`. Check the suggested range, `2:1` to `2:5`. Edit the first or last aayah if needed.
3. Tap **Start today**. The calendar selects the new passage. Today is for memorisation. Daily readings begin tomorrow.
   - If the range is invalid, focus returns to **First aayah**. Edit either endpoint to clear the warning. If saving fails, use **Retry save** to keep the original start date.

![Signed-in New page form with the first and last aayah filled in for page 2](screenshots/newpage.png)

## Preview a passage

1. In **New page**, enter page `291` and change **Last aayah** to `17:97`. Tap **Preview passage**. A soft rose band follows the selected aayaat across their printed lines.
2. With the default reading preference, tap **Next page** to follow the passage onto page 292. Tap **Previous page** to go back. If the page fails to load, use the reference above it or tap **Retry**.
3. Tap **Close preview** or press Escape. You return to the preview button with your edits intact. Opening the preview doesn’t start the page or log a repetition.
4. In **Reading results**, tap **Preview passage** beside a recommendation to see just that range highlighted. The preview uses your current reading preference. If the edition can’t show the passage, the original reference stays visible.

![The Mushaf highlights 17:89–96 on page 291 and leaves the preceding aayaat unmarked](screenshots/preview.png)

## Complete a scheduled reading

If the book can’t open, tap **Retry**. The calendar stays hidden when the saved history contains duplicate enrolments or more than one result for the same scheduled reading.

1. Open **Today** and check **To recite**. Each reading shows the page, surah, aayaat and due date. Missed readings stay listed separately.
2. Recite the passage. Tap **Add screenshot** to review your marks. If you can’t use a screenshot, tap **Can’t use a screenshot?**. For other editions, the manual controls appear directly. Enter the count or leave it blank for zero, then tap **Complete**.
3. Check the count under the scheduled date. Use **Previous week** or **Next week** to review the calendar. If saving fails, the count stays in the form. Focus moves to **Retry save** unless you moved elsewhere.

![Today showing one of two readings complete and the screenshot action for page 291](screenshots/today.png)

## Check a page’s progress

1. Expand **This week** to see the pages left each day and the next cycle boundary when it falls in that week. Below the summary, the calendar lists pages in numerical order under the surah where each passage begins.
2. Select a page and open **All pages**. Check its stage and next reading. **Enters** gives the date a qualifying page will enter the next cycle. Open **All stages** and swipe from **Consolidation** to **1–9**. Each date marks the start of a stage.
3. Tap a page in the summary or a stage cell such as **Current** under **1–9**. The details show the next due date and all scheduled readings. A late reading shows its actual completion date beside the original due date.
4. Tap **Close page details** or press Escape to return to the same cell. Choose **Today** to see the selected page in the calendar.

![Today with sample pages 282 and 283 under Al-Isra and page 297 under Al-Kahf](screenshots/calendar-surahs.png)

![All pages grouped under surahs 17 and 18](screenshots/pages.png)

![All stages scrolled to 1–9 with both surah headings visible and sample page 297 selected](screenshots/progression.png)

![Page 2 showing the reading due on 21 December completed on 23 December and the next reading due on 28 December](screenshots/readings.png)

## Find a graduated passage

1. In **Today**, complete a reading in **1–9**. If your account follows a ten-day cycle, the passage stays in 1–9 until the next cycle starts. The pattern repeats as needed. Without a cycle, the passage graduates as soon as you complete the final reading.
2. Open **All pages** when the new cycle starts. All eligible passages appear under **Graduated** with their start and graduation dates. Tap **Mistake history** to check the actual reading dates.
3. With a ten-day cycle, check **Next revision** on each graduated page. Open **This week** from **Today** to see the schedule. Each page repeats every ten days from its previous due date. Reading late leaves the next date unchanged.
4. Return to **Today**. Finish any missed readings under **To recite** and log any remaining practice under **Reading results**.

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
4. Check the score for the aayah and the whole session. **Superseded** means you completed a later scheduled reading before finishing all three repetitions. The history keeps the repetitions you finished.
5. Tap **Close mistake history** or press Escape to return to the same place in **Today**.

## Log extra practice

1. Open **Reading results**. Active practice appears first. Open **Marked words** to expand an excerpt, **Score breakdown** for the calculation or **Earlier readings** for older results. A score of 3 or more gives you three repetitions. If you entered only a count, practise the whole assignment.
2. For marked words, check the quarters and aayaat listed under **Practise**. For example, marks at `17:90:1`, `17:92:8` and `17:95:5` on page 291 suggest **17:89–96** when the assignment covers the full page.
3. Tap **Preview passage** and read each suggested range once, then tap **Log repetition** in the preview or results. You can do all three today or spread them over the time shown. If saving fails, tap **Retry repetition**.
4. Reopen the book to check your total. The next scheduled reading stays on time. Any repetitions left when you complete it or pass the deadline appear as incomplete.

![Reading results for page 291 showing 17:89–96, the three marked aayaat, one saved repetition and the deadline](screenshots/repetitions.png)

![Arabic excerpts for three marked words with different underlines for mistakes and peeks](screenshots/marked.png)

The book divides the printed lines of Quran text in the saved edition into quarters, using each line’s midpoint. It skips headings and opening decorations. Two neighbouring quarters form a half. Three show the actual span. All four cover the full assignment.

Each range includes the aayah before and after a mistake where the assignment allows it, even across pages. Overlapping ranges merge. The book flags missing context and suggests the whole assignment if it can’t locate every mark. History can raise a current mark’s score. A historical highlight alone adds no practice.
