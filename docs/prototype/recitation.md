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

The sunrise icon in **Today** shows the deadline. After midnight the previous day stays open while any of its scheduled readings remain unfinished, up to local sunrise or the 6 am fallback. As soon as those readings are complete, **Today** advances and **Completed yesterday** holds the previous queue. The next queue can start before sunrise. The planner keeps the original scheduled and actual recitation dates. Section choices persist per account in the current tab until the session ends.

**Today** opens one reading. Use **Up next** and **Overdue** for the others, even on a rest day. If you miss Monday, Tuesday still offers both readings. Completing either leaves Wednesday’s schedule unchanged. **This week** has expandable days and an optional **Grid view**. Open **Future readings** for the next 90 days by date or by page. Search **All pages** by page number or surah. Choose **Compare stages** to see the progression grid.

For QUL 1405H, choose **Paste image** or **Upload image**. Check the whole page and printed number against the detected marks. **Change image** lets you check another screenshot and confirm replacement. Use **Edit reading** for a previously saved result. Each aayah keeps its marks together. A first-word mark includes the end and number of the preceding aayah when available in the same surah. Tap **Full aayah** for context. If text is unavailable, the reference remains visible. Choose **Enter mistakes manually** to skip recognition. Other editions open with manual entry.

Enter a count or leave it blank for an unknown result. Enter zero explicitly for a clean reading. You can record the local recitation date and time before choosing **Complete**. The calendar shows the count and completion date under the original scheduled date. It returns to the saved passage unless you moved to another control.

If the save fails, **Retry save** keeps the count you entered. If the first request already succeeded, the ledger shows the count saved by that request. If you move focus to the page menu while the book reloads or saves an entry, focus stays there.

## Count mistakes and log practice

**Reading results** shows recent readings and changes since the previous reading. Expand **Marked words** for the excerpts and **Earlier readings** for past sessions. **History** switches between individual readings and frequently marked aayaat.

A run of adjacent marked words within an aayah counts once, even when the mark type changes. A correct word or a new aayah starts a new run. The reader can correct the grouping, mark type and history colour. Colours do not affect counts. For three or more mistakes on the latest reading today or yesterday, the planner suggests a passage for practice.

**In salah** and **Repeated** each log the selected range once per local day. Each has its own Undo. Practice history compares the same range before and after practice where the order and counts are known. These actions leave the schedule unchanged.

**Mistakes by time of day** uses the supplied period or the exact time in the stored recitation zone. The planner excludes partial pages and unknown counts or times. It requires five readings per period for an average. **Same pages** matches edition, page number, actual gap in days and the set of practice types in that interval. Ambiguous gaps are excluded. Matched conditions receive equal weight within a page, then each page has equal weight. At least five matched pages are required.

## Set up and verify saves

Deploy the nullable-count reader before importing readings without counts. Apply the `hifz_unrecorded_mistakes` migration before storing null counts. A missing count preserves completion and cycle eligibility and is excluded from averages. Never infer missing counts from zeros alone.

The planner reads the signed-in account’s optional `user_metadata.hifz_cycle_start` as a calendar date in `YYYY-MM-DD` format. This is the first cycle start. The planner calculates later starts at ten-day intervals and derives graduation from saved readings when the book opens. Changing this date recalculates graduation dates. There is no cycle editor in Profile yet.

Apply migrations through [reading details](../../supabase/migrations/20261230112900_prototype_hifz_reading_details.sql) before releasing this client. The planner reads practice through nested PostgREST relationships on the completion. It inserts into or deletes from `prototype_hifz__salah` and `prototype_hifz__repeats` and confirms the result by reloading. The original repetition total is retained without inventing dates.

Corrections use PATCH on `prototype_hifz_completions`, filtered by the account, edition, page, aayah range, start date and scheduled date. A server trigger determines full-page eligibility. The original `recorded_at` stays unchanged. `image_added_at` records local image selection as an instant. Images remain on the device. `time_source` distinguishes just now, exact manual entry and an approximate period. Older readings keep their time unset until the reader supplies it.

Apply the Supabase migrations before deploying. The app uses the existing Prototype account configuration. Each learner can read and add only their own passages in `prototype_hifz_pages` and readings in `prototype_hifz_completions`. QUL reads bundled word references. Set `VITE_MUSHAF_READER_HOSTED_URL` for Foundation pages beyond page 1. Edited passages use the Quran Reader chapter catalogue to check the aayah numbers.

The database checks each new passage against the selected edition. Foundation saves require the corresponding page in the [published database edition](../../docs/database/README.md#hifz-revision-planner). A local page-one preview alone cannot verify a save.

The calendar calls `listPages(account, signal)` for the signed-in learner. The [enrolment client](../../apps/prototype/hifz-revision-planner/enrolment.ts) reads up to 100 passages at a time in a stable order. It checks each `Content-Range` against the first total before showing the book. A missing count, repeated range or changed total prompts a reload. The browser must be able to read that response header. Use `startPage(account, record)` to save a passage.

The client also rejects duplicate enrolments across the full book and duplicate scheduled dates within one enrolment’s completions. The same passage can start on different dates. Several readings can be completed on the same day.

Run `pnpm --filter @scratch-pages/ui storybook` and open **Prototypes → Hifz Revision Planner** for the screen examples and the empty, saving, failed save and completed states. Run `pnpm --filter prototype test hifz-revision-planner` for interaction tests. The built Pages artifact can be checked with `pnpm test:pages recitation-calendar.e2e.ts`.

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

The [Impeccable configuration](../../apps/prototype/.impeccable/config.json) exempts four synthetic colours only in the recognition fixtures. The orange gradient and the [marked word underline](../../apps/prototype/hifz-revision-planner/marked-aayah.tsx) each have a single-line exception. Run `impeccable detect --report-unused-ignores hifz-revision-planner/recitation-book.css hifz-revision-planner/marked-aayah.tsx tests/catalogue/recognition.e2e.ts` from `apps/prototype` to check both the exceptions and any new findings.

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
