# Recitation Book

Use the weekly calendar to track a passage from its first reading through revision. [Run Prototype](../../apps/prototype/README.md#development) and open `quran-hifz/`. Guests and Storybook use a sample ledger that resets on reload.

## Start a passage

Sign in through **Page menu** and choose **New page**. Select QUL 1421H or Quran Foundation 1441H and enter the page number. Check the printed boundaries or edit the first and last aayah in `surah:aayah` form. A passage can cross a page or surah boundary and must include part of the selected page.

**Start today** uses the local date when you press the button. If the reader cannot confirm the save, it locks the submitted range. **Retry save** sends the same passage and date, even after midnight. To change the range, go back to **Today** and start a new entry.

The calendar selects the saved entry. When the same passage appears twice, its start date distinguishes the two rows for screen readers. Open the same account on another device to see the weekly calendar. Select a page to inspect its passage or choose a memorisation date to revisit an earlier week.

## Complete a reading

Use **Next week** and **Previous week** to follow a passage. Recite daily on days 2–7. Day 8 starts 1–1 with a rest day. The calendar shows each reading and rest day through 1–9, ending on day 76. **Next due** includes today if the reading is still outstanding.

**Recitations** lists every reading due today or overdue, even on a rest day. If you miss Monday, Tuesday shows both readings for the same passage. Completing either one leaves Wednesday’s schedule unchanged.

Enter a mistake count or leave it blank for zero, then choose **Complete**. The calendar shows the count and local completion date under the original scheduled date. It returns to the saved passage unless you’ve moved to another control. If you select a different page while saving, that page stays selected.

If the save fails, **Retry save** keeps the count you entered. If the first request already succeeded, the ledger shows the count saved by that request. If you move focus to the page menu while the book reloads or saves an entry, focus stays there.

## Set up and verify saves

Apply the Supabase migrations before deploying. The app uses the existing Prototype account configuration. Each learner can read and add only their own passages in `prototype_hifz_pages` and readings in `prototype_hifz_completions`. QUL reads bundled word references. Set `VITE_QURAN_COM_MUSHAF_HOSTED_URL` for Foundation pages beyond page 1. Edited passages use the Quran Reader chapter catalogue to check the aayah numbers.

The database checks each new passage against the selected edition. Foundation saves require the corresponding page in the [published database edition](../../docs/database/README.md#recitation-book). A local page-one preview alone cannot verify a save.

The calendar calls `listPages(account, signal)` for the signed-in learner. The [enrolment client](../../apps/prototype/quran-hifz/enrolment.ts) reads up to 100 passages at a time in a stable order. It checks each `Content-Range` against the first total before showing the book. A missing count, repeated range or changed total prompts a reload. The browser must be able to read that response header. Use `startPage(account, record)` to save a passage.

The client also rejects duplicate enrolments across the full book and duplicate scheduled dates within one enrolment’s completions. The same passage can start on different dates. Several readings can be completed on the same day.

Run `pnpm --filter @scratch-pages/ui storybook` and open **Prototypes → Recitation Book** for the screen examples and the empty, saving, failed save and completed states. Run `pnpm --filter prototype test quran-hifz` for interaction tests. The built Pages artifact can be checked with `pnpm test:pages quran-hifz.e2e.ts`.

[Design decisions and rendered examples](../../apps/prototype/quran-hifz/design-history/recitation-book-ledger/decision.md)
