# Hifz Revision Planner

Use the weekly calendar to track a passage from its first reading through revision. [Run Prototype](../../apps/prototype/README.md#development) and open `hifz-revision-planner/`. Guests and Storybook use a sample ledger that resets on reload.

## Start a passage

Sign in through **Page menu** and choose **New page**. Enter a page number. New entries use your [reading preference](accounts.md#reading-preference). Existing entries keep their edition. Check the printed boundaries or edit the first and last aayah in `surah:aayah` form. A passage can cross a page or surah boundary and must include part of the selected page.

**Start today** uses the local date when you press the button. If the reader cannot confirm the save, it locks the submitted range. **Retry save** sends the same passage and date, even after midnight. To change the range, go back to **Today** and start a new entry.

The calendar selects the saved entry. When the same passage appears twice, its start date distinguishes the two rows for screen readers. Open the same account on another device to see the weekly calendar. Select a page to inspect its passage or choose a memorisation date to revisit an earlier week.

## Complete a reading

Use **Next week** and **Previous week** to follow a passage. Recite daily on days 2–7. Day 8 starts 1–1 with a rest day. The calendar covers 76 days through 1–9. **Next due** includes today if the reading is still outstanding.

With a ten-day revision cycle, the first reading you complete in 1–9 qualifies the passage for the next cycle. Every qualifying passage graduates together on the next cycle start. For example, if a cycle starts on 20 December, a reading completed on 29 December qualifies for 30 December. A reading completed on 30 December qualifies for 9 January. The actual completion date determines eligibility, even for a late reading.

The 1–9 pattern continues after graduation for accounts with a ten-day cycle. Each reading falls ten days after the previous scheduled reading, even if you complete it late. A page due on 25 December that graduates on 30 December is next due on 4 January. **All pages → Graduated** shows the next revision and the passage history. **This week** includes graduated pages in the cycle. Missed readings and outstanding practice stay in **Today**.

Without a cycle, the original 1–9 reading graduates the passage immediately and ends its schedule.

**To recite** lists every reading due today or overdue, even on a rest day. If you miss Monday, Tuesday shows both readings for the same passage. Completing either one leaves Wednesday’s schedule unchanged. Expand **This week** for daily page lists and the calendar. **All pages** groups passages by their opening surah and sorts them by page. Open **All stages** for the progression grid.

For QUL 1405H, choose **Add screenshot** and review the suggested marks on your device. Tap an Arabic excerpt to see the full aayah from the saved edition. When the text cannot be matched, the reference remains visible. For manual entry, choose **Can’t use a screenshot?**. Other editions open with manual entry.

Enter a mistake count or leave it blank for zero, then choose **Complete**. The calendar shows the count and local completion date under the original scheduled date. It returns to the saved passage unless you’ve moved to another control. If you select a different page while saving, that page stays selected.

If the save fails, **Retry save** keeps the count you entered. If the first request already succeeded, the ledger shows the count saved by that request. If you move focus to the page menu while the book reloads or saves an entry, focus stays there.

## Score a reading and log practice

**Reading results** prioritises outstanding practice. Expand **Marked words** for the excerpts or **Score breakdown** for the calculation. **Earlier readings** keeps past sessions out of the daily list. The practice preview shades the assigned aayaat and lets you log a repetition without leaving the Mushaf.

A manual count has the same score. To record details, choose **Mark words** and add each current mistake, peek or tashkeel mark by word reference. Select a history colour only if a highlight covers that word. Adding the same reference again replaces its mark.

Adjacent marked words in one aayah count as one run, even when the kind changes. A correct word or a new aayah starts a separate run. Each run contributes once, using the strongest highlight on its marked words. The provisional weights are 1 for no highlight, 1.25 for green, 1.5 for yellow and 2 for red. Two separate yellow runs give a count of 2 and a score of 3. The calendar keeps the original count.

At a score of 3 or more, **Reading results** offers three repetitions. Finish by the earlier of two calendar days after completion and the day before the next scheduled reading. If the next reading is already due, practise today before completing it. You can split the repetitions any way you like. The next reading for that enrolment supersedes unfinished practice without changing the schedule.

## Set up and verify saves

The [simulation](https://usmaanalii.github.io/personal-tools/hifz-revision-planner/?simulate=291) uses a sample QUL 1405H page and keeps its completion and repetitions in memory. It does not mount the account ledger. Reload to discard the sample.

Deploy the nullable-count reader before importing readings without counts. Apply the `hifz_unrecorded_mistakes` migration before storing null counts. A missing count preserves completion and cycle eligibility without assigning a score. Never infer missing counts from zeros alone.

The planner reads the signed-in account’s optional `user_metadata.hifz_cycle_start` as a calendar date in `YYYY-MM-DD` format. This is the first cycle start. The planner calculates later starts at ten-day intervals and derives graduation from saved readings when the book opens. Changing this date recalculates graduation dates. There is no cycle editor in Profile yet.

Apply `20261226195600_hifz_practice.sql` before releasing the updated client. The ledger reads the marks and repetition total on each completion. Only the learner can log practice. The client updates the repetition total only when the previous count still matches, then reads the book again to confirm it. Retrying a lost response cannot add the same repetition twice.

Apply the Supabase migrations before deploying. The app uses the existing Prototype account configuration. Each learner can read and add only their own passages in `prototype_hifz_pages` and readings in `prototype_hifz_completions`. QUL reads bundled word references. Set `VITE_MUSHAF_READER_HOSTED_URL` for Foundation pages beyond page 1. Edited passages use the Quran Reader chapter catalogue to check the aayah numbers.

The database checks each new passage against the selected edition. Foundation saves require the corresponding page in the [published database edition](../../docs/database/README.md#hifz-revision-planner). A local page-one preview alone cannot verify a save.

The calendar calls `listPages(account, signal)` for the signed-in learner. The [enrolment client](../../apps/prototype/hifz-revision-planner/enrolment.ts) reads up to 100 passages at a time in a stable order. It checks each `Content-Range` against the first total before showing the book. A missing count, repeated range or changed total prompts a reload. The browser must be able to read that response header. Use `startPage(account, record)` to save a passage.

The client also rejects duplicate enrolments across the full book and duplicate scheduled dates within one enrolment’s completions. The same passage can start on different dates. Several readings can be completed on the same day.

Run `pnpm --filter @scratch-pages/ui storybook` and open **Prototypes → Hifz Revision Planner** for the screen examples and the empty, saving, failed save and completed states. Run `pnpm --filter prototype test hifz-revision-planner` for interaction tests. The built Pages artifact can be checked with `pnpm test:pages hifz-revision-planner.e2e.ts`.

[Design decisions and rendered examples](../../apps/prototype/hifz-revision-planner/design-history/recitation-book-ledger/decision.md)

## Check screenshot recognition in Storybook

Open **Prototypes → Hifz Revision Planner → Recognition**. Leave **Page number** blank and paste or choose an upright QUL 1405H screenshot with the whole sheet visible. If the browser does not offer image paste, use **Choose File**.

Check the suggested number against the footer. The checker compares the bottom row of digits (0–9) with samples drawn on the device. Small, cropped or unfamiliar digits can produce a blank or incorrect number. Enter or correct any page from 1 to 604 to recheck the current image. A number entered before choosing a file overrides detection until you clear the field.

Compare the preview with the highlighted words. Each reference gives the surah, aayah and word number. Select a word to remove its marks or add a missing mistake. With a keyboard, use the arrow keys and Enter. Use the ordinary **Recitations** form to record a count. The experiment saves nothing to the ledger.

**Discard image**, cancelling the file picker, replacing the image and leaving the story clear the temporary preview and candidates. The browser decodes the file into a bitmap, draws it to a canvas and closes the bitmap. The picker resets immediately. A superseded decode cannot repopulate the canvas. The browser requests the selected page’s public layout and font by page number. Image data stays on your device.

### What the experiment can recognise

The [shared renderer from #117](https://github.com/usmaanalii/personal-tools/issues/117) supplies QUL word references and printed positions. [#135](https://github.com/usmaanalii/personal-tools/issues/135) separates editions. Keep all 15 lines visible across the full width. You can leave the chapter heading and page number in place. **Page aligned. No coloured marks detected.** means the detector found the layout but no qualifying coloured text. Pale background highlights alone do not count as mistakes.

For sheets within 1.5% of the printed aspect ratio, the detector scales word positions directly. For taller images, it looks for regularly spaced text lines and uses the first and last to align the word boxes. Opening pages and chapter headings can interrupt that spacing. Wider images outside the tolerance, inconsistent line spacing and pages with plausible ink coverage in fewer than 96% of boxes fall back to manual entry. A different page with similar spacing could pass, so always check the page number.

LCD text rendering can leave a thin coloured edge on black letters. To filter those edges, the detector needs at least five pixels of the same mark category in a word, including two side by side on the same row. It can miss marks that are only one pixel wide.

Run `pnpm --filter @scratch-pages/ui build:storybook`, then `pnpm test:catalogue recognition.e2e.ts`. The [browser fixtures](../../apps/prototype/tests/catalogue/recognition.e2e.ts) colour the printed glyphs and capture synthetic PNG and JPEG images in memory. No private screenshot is included.

[Tarteel’s guide](https://support.tarteel.ai/en/articles/12414495-understanding-mistake-highlight-colors) distinguishes historical highlights from current recitation mistakes. The small JPEG test uses soft gradients with approximate red `#FCD4D4`, orange `#FBE5D6`, yellow `#FBF7D5` and green `#EBF9D4` centres. Black words on those backgrounds should produce no suggestions. The pale orange word should produce one tashkeel suggestion.

Other samples cover light brown peeks, coral mistakes and neighbouring letters that overlap a word’s edge. On pale backgrounds the checker can accept light marks beside black ink when enough adjacent pixels share a colour. A few brown pixels on a predominantly red word no longer add a second peek. Strong highlights and tightly spaced words can still affect the result.

| Chromium fixture                                 | Exact word matches | Missed | False |
| ------------------------------------------------ | -----------------: | -----: | ----: |
| Red mistakes on mixed history                    |                5/5 |      0 |     0 |
| Brown peeks on mixed history                     |                3/3 |      0 |     0 |
| Orange upper glyph on a separate sheet           |                1/1 |      0 |     0 |
| Red word and 140 black words on deep red history |                1/1 |      0 |     0 |

The samples use red `#d51932`, brown `#875029` and orange `#ed830c` with green, amber, pink and deep red backgrounds. The orange example simulates tashkeel by colouring the top of a glyph. The detector recognises colour at a word position. It cannot distinguish an individual vowel sign or group adjacent words into one event.

On macOS with Playwright mobile emulation at 390 × 844, both engines returned all eight mixed-history labels at both scales. Median time from file change to rendered status over five selections was 6.7 ms in Chromium and 12 ms in WebKit at 358 × 657 pixels. At 1074 × 1971 it was 24.2 ms and 37 ms respectively. These timings predate the pale background check. Physical phone runtime, other colour palettes and compression levels, crops, dark mode, other pages and Foundation 1441H remain unverified. Treat every match as a suggestion.

The isolated Storybook browser check observed no requests (including Supabase) or console messages after selection. Local and session storage, IndexedDB listings and Cache Storage names stayed unchanged. It checked cleared canvas pixels and results after discard and simulated cancel and page exit. The replacement check used an unreadable file. These checks cover the experiment, not browser or operating system file history.
