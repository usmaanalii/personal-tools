# Workset handoff · 2 January 2027

## Resume v3 on draft #347

[Tracker and checks](https://github.com/usmaanalii/personal-tools/pull/347) · [Synthetic preview](https://personal-tools-preview-git-feat-274-workset-v3-usyyys-projects.vercel.app/workset/) · [Mobile v3 designs and walkthrough](https://github.com/usmaanalii/personal-tools/pull/274#issuecomment-8250495419) · [Training decisions](DATA.md#agreed-training-behaviour)

Continue on `feat/274-workset-v3` in the separate `workset-v3` worktree. Check the current remote tips, comments and preview before continuing. Draft #347 targets `main` and includes the full history of #274 through `94b0a90`. Use #347 for review. Leave the legacy branch and its deployment settings intact.

**Step 1.** The sample starts with warm-ups off. Only Lat Pulldown is interactive in Upper A. Bench Press and Cable Row demonstrate a partial finish. Lower A exposes a one-off Squat target. History keeps corrections, and Progress compares the accepted revision with Base R4. See [mobile checks](README.md#check-the-sample-on-a-phone). A new private session gives a fresh sample.

**Step 2 · equipment and variations.** Local checkpoint on top of [f8c09e5](https://github.com/usmaanalii/personal-tools/commit/f8c09e51ce2765abd55c7c1c78d17f9473218c22). The synthetic Lat Pulldown editor covers three stations, compatible attachments, independent grip settings, work weight and a setup cue. The logger records scoped switches and separate exercises. See [equipment checks](README.md#check-equipment-and-variations) and [matching and storage](DATA.md#equipment-in-the-v3-sample). The original step 1 checklist was marked complete by the tester. Step 2 needs its own phone and screen-reader check.

**Step 3 · progression and adjustments.** Local work builds on the published Step 2 revision `c601b4fe62e25e0077a794dd65bb1d7e1982cd21`. See [manual checks](README.md#check-progression-and-adjustments) and [sample scope](DATA.md#equipment-in-the-v3-sample). The local production build passed 115 Workset tests, strict TypeScript and seven Chromium journeys. Physical phone and spoken announcements remain open. The sample still ends at Lower A with a preview of the following Upper A.

**Step 4 · local checkpoint.** Built on published Step 3 at `8463aefec6bca53d69fd294f6cdf69858c5e724f`. The synthetic split now repeats. See [logging and recovery checks](README.md#check-logging-and-recovery) and [local storage boundaries](DATA.md#workout-recovery-in-the-v3-sample). Step 3’s seven automated scenarios passed in Chromium and WebKit. Physical phone and spoken screen-reader checks remain open. The built sample needs a first online visit before offline reopening. Use an isolated profile and keep it open across tabs.

**Step 4 phone follow-up.** The tester reported the completion and History checklist passed on published Step 4 at `c77ef2ae213204f74fa8ca7a49d10427caaf2616`. Local changes keep Finish at the top right, group optional fields under Set options and reserve room for the browser toolbar. The synthetic build passed 136 tests and 33 browser checks across Chromium, Firefox and WebKit. The smaller viewport simulates keyboard space. Verify the toolbar and numeric keyboard on an iPhone after deployment. Spoken screen-reader checks remain open.

**Repeated scrolling.** On preview `9ea4046dea454c49b37ccba1202bf299c380e963`, the tester reported repeated scrolling. The local fix removes the scroll on set changes. After numeric focus, the editor treats a height reduction greater than 96 CSS pixels as a possible keyboard opening. It waits 180 ms for resizing to settle and scrolls once if the action is obscured. A swipe cancels the adjustment. The synthetic build passed 136 tests and 48 browser checks. Browser tests simulate toolbar and keyboard changes.

**Step 5 · local checkpoint.** The owner passed the scrolling checklist on `0a2a024e8af41807e7d04bb85c6613d40c888c3a`. Plan now schedules split edits from the next round. Copies use separate roles unless explicitly continued. Finish a block manually to enter Freestyle. Trials remain in local History. Review a trial in a draft, confirm the destination exercise, weight and rule, save the draft, then start the block from Plan. Only a saved draft survives a reload.

The synthetic build passed 150 tests and 51 browser checks in Chromium, WebKit and Firefox. Offline QA covered trial recovery, deferral, keeping and tweaking the plan, adding a trial, starting Strength and reopening History. The 320 px Chromium scan found no axe violations or horizontal overflow on eight screens. Physical phone and spoken feedback remain unverified for Step 5.

**Step 5 phone QA passed.** Main and the Workset lockfile repair reached draft #347 at `0891e56b293a4a60331c5e6cc3cef9262463a80a`. The previously failing Pages contract check passed. The protected preview still uses the local sample.

**Step 6 · local rehearsal.** See [setup and checks](DATA.md#synthetic-sync-rehearsal). Two browser profiles shared a disposable Supabase journal. Replaying eight operations twice into a second database returned the same eight receipts and identical ordered events. The old backup formats, device state, source reconciliation and SQL backfill have separate tests. No hosted archive or owner credentials were used.

**Step 6 follow-up.** The owner passed the single-device offline check on `dbeb143`. The local rehearsal now supports [reviewing competing finishes](DATA.md#check-finish-choices-without-a-database) for one occurrence. Keeping the synced finish archives the device copy locally. Choosing the device finish queues a correction against the saved revision. The import helpers preserve file-specific decisions and exercise mappings in recovery backups. No historical records were converted outside synthetic tests.

Both finish choices passed against disposable Supabase in Chromium, Firefox and WebKit. With either reconnect order, both profiles reloaded with one seven-rep Upper A session and Lower A next.

**Step 6a.** [Review imported workouts](DATA.md#review-imported-workouts-on-this-device) covers 248 synthetic multi-exercise workouts and a separate two-workout duplicate scenario. Only Lat Pulldown has mapping controls. Single changes and batches stay on this device. The hosted sample still shows its original example.

**Steps 6b–6c.** The [multi-exercise fixture](DATA.md#review-several-exercises-in-one-workout) adds Bench Press, Cable Row and Squat. [History](DATA.md#check-finish-choices-without-a-database) can resolve finishes and skips independently across workouts. Undo reopens the choice unless a later edit superseded it. These flows run only in the rehearsal.

**Step 6d.** The [rollback rehearsal](DATA.md#rehearse-rollback-after-new-saves) reconstructs a synthetic snapshot in memory after later saves. Private export, storage and restore through both deployed clients remain unverified.

**Step 6e.** The [access rehearsal](DATA.md#check-access-after-a-rejected-sync) hides training after the server denies access. It keeps the unsent draft and checks access before retrying. Only the disposable Site and Auth fixtures exercise this path. The hosted preview still runs the local sample.

**Step 6f.** [Paged sync](DATA.md#check-paged-sync) checks previous revisions and fetches the missing journal pages before updating the device. The SQL change belongs to the disposable rehearsal only. The hosted sample and deployment migrations are unchanged.

**Step 6g.** [Workout validation](DATA.md#check-workout-validation) runs in the synthetic loopback servers and disposable database. The client compares normalised records so a change in property order cannot resubmit the same revision. Before release, establish who owns the original prescription and ensure every write passes through validation.

**Step 6h.** Both synthetic servers now [derive workout prescriptions](DATA.md#check-workout-validation) from accepted history. New writes require the same journal cursor at validation and save. A competing skip prevents stale drafts from replaying while keeping the offline finish for review.

**Step 6i.** The [write boundary](DATA.md#check-the-write-boundary) requires the rehearsal server token alongside either client credential. Both profiles use the same field validation. Setup and adjustment changes preserve their history. The owner-to-Site check covers a 52.5 kg setup with a one-off 55 kg target. No deployment migration or hosted credential changed.

**Step 6j.** Each synthetic server [fetches only new journal events](DATA.md#check-incremental-validation-reads) after the initial read. The 52-event fixture checks the requested cursors. Corrections retain the original prescription and retries still require database access. No journal records are pruned.

**Step 6k.** The [synthetic validation benchmark](DATA.md#measure-validation-on-longer-histories) measured 52 to 1000 workouts. At 1000 workouts the primed validator fetched one event, took a median 134 ms and retained an estimated 22.64 MiB of additional JavaScript heap. The benchmark excludes browser, database and network time.

**Step 6l.** Across seven [primed save profiles](DATA.md#profile-a-primed-save) with 1000 synthetic workouts, parsing the accepted journal again accounted for a median 68.1% of CPU samples. Validation behaviour is unchanged.

**Step 6m.** The rehearsal forwarder [reuses validated pages](DATA.md#reuse-validated-journal-pages). With 1000 synthetic workouts, the median primed save fell from 133.89 ms to 28.16 ms. The full history remains available. The Workset build passed 247 tests, including corrections, retries and overlapping reads. Separate local checks rejected malformed and duplicate event IDs at both validation entry points.

**Step 6n.** The [populated archive rehearsal](DATA.md#rehearse-the-switch-on-a-populated-archive) passed locally with synthetic SQL identities. Both roles lost legacy write access. An owner finish and Site retry produced one receipt. In-memory rollback preserved the old records, plan, device draft and new finish. The build passed 249 tests with the database checks enabled.

**Step 6o.** The [second database rehearsal](DATA.md#restore-into-a-second-database) passed locally. Both synthetic roles read the same history before retry. Missing legacy fields remained absent, the protected seed stayed owner-only and the Site retry returned the same receipt. The build passed 250 tests with database checks enabled.

**Step 6p–6r · isolated rehearsal.** The [two-client recovery check](DATA.md#recover-both-clients-after-offline-writes) restored Upper A, reloaded a Site skip offline and accepted an owner skip after reconnection. A second fresh local Supabase project replayed all three receipts. Both fresh profiles saw Lower B next, two skips and one 50 kg × 8 / 8 / 8 in Chromium, Firefox and WebKit. A shortened feed failed before replay. The journal now references the archive, selecting a test journal requires the validator and offline access requires a successful first read.

The local sample build passed 252 tests with both database options enabled. Playwright passed 51 sync cases, six reverse-order checks, one restored write journey, three post-rollback reads and 91 import and finish-review checks. The screenshot comparison ran in macOS Chromium only. No additional phone checks apply to the hosted sample.

**Staging integration · local.** The [staging handler](DATA.md#deployment-boundaries) now handles both profiles outside Playwright. The fixture still supplies their synthetic identities. The build passed 257 tests, including HTTP credential and error handling. All 51 sync checks, six reversed conflict checks, the restored-write journey and three post-rollback reads passed against disposable Supabase. The shared QA project had no isolated branch at inspection. No hosted binding or live archive was changed.

**Next.** Keep Step 6 open on #347. The [deployment boundaries](DATA.md#deployment-boundaries) still need a deployable schema and trusted calculation and identity checks, an approved offline access policy, historical conversion and conflict review, and recovery through both deployed clients on isolated data. The local Site identity was simulated. The production archive and private Site are outside this rehearsal. Editable dated plans remain open. Never send a partial history to the legacy save function.

**Recovery.** If another tab saved first, reload and check History for the copy marked **For review**. Reconciliation is manual. Keep the browser profile open while reviewing. The sample has no cloud queue, cross-device restore or production account access. Keep the parent settings and redirect unchanged. Leave the private Site alone.

**Verification.** The step 2 local build passed 89 Workset tests and six Chromium tests. The one-set and Plan paths ran at 320, 398 and 768 px. At 398 px all scopes and cancellation ran, with automated accessibility checks on nine views. Wait for the selected load to appear in the logger before refreshing. A reload during the local write can restore the previous state. The parent baseline passed the workspace, Pages fixture, database, ownership and local API suites. No test here verifies a live account or a cross-device save.

## Existing logger on #274 · historical context

[Open the Vercel branch preview](https://personal-tools-preview-git-codex-workset-e84ac6-usyyys-projects.vercel.app/workset/) · [Draft PR #274](https://github.com/usmaanalii/personal-tools/pull/274) · [Design archive](design-history/mobile-logging/README.md) · [Setup guide](README.md)

The hosting and verification notes below describe the original logger. The mobile v3 handoff above supersedes the earlier design directions.

The user logs almost every workout on a phone. Keep **Log workout** first. Flat, incline, dumbbell and incline dumbbell bench are distinct exercises. Choose the movement before its rep range. Keep machine and gym identity with each lift. Rest targets, actual rest and fatigue notes belong to the set after the break. The [design notes](DESIGN.md) cover the Gym Hero reference.

Open [the gallery](design-history/mobile-logging/index.html) locally or browse [the captures](design-history/mobile-logging/README.md) on GitHub. There are 16 phone screens, a desktop overview, two early concept boards and a separate interactive walkthrough. The Storybook record is available with `STORYBOOK_DESIGN_HISTORY_PREVIEW=1 corepack pnpm --filter @scratch-pages/ui storybook`. It stays out of the published catalogue.

## Hosting and data

- The `personal-tools-preview` Vercel project deploys from Git. Commit `4bef2d38` added the separate Workset build at `/workset/`. The Prototype root still uses its QA project. Workset uses two public, branch-specific settings to reach the Personal Tools database. See [Vercel preview setup](README.md#vercel-preview).
- Commits `c7ac8688` and `590eda7e` share the Prototype Google button, email form and PKCE callback parser with Workset. Each app keeps its own Supabase session. The owner confirmed adding the [exact preview redirect URL](README.md#vercel-preview) to the Personal Tools project. Preserve the trailing slash and use the stable branch address.
- Enter the verified Personal Tools address matching the owner's Vercel email and choose **Send sign-in link**. Open the newest link on the same device in the browser that requested it. Google works for an identity linked to the archive owner. **Use a password instead** remains available. The preview needs no ChatGPT session.
- Opening the page requires a connection. After opening it, saves are local first. **Import & backup** shows sync status, retry, conflict resolution and sign-out. Drafts stay on the device. Commit `cc3cf6a8` separates drafts by owner and handles expired sessions.
- Both [database migrations](DATA.md#archive-ownership-and-access) are applied. The original CSV is stored compressed behind row-level security and matched the upload byte for byte. Keep the export, owner ID, credentials and personal standalone HTML out of Git. Preserve the singleton and 900 historical workout rows. The import contains 17,573 sets, 915 original exercise labels and 382 identified movements.
- The [owner-only Site](https://workset-training-log.steelyhoneysuckle.chatgpt.site) remains a separate deployment, last verified at version 2, source revision `e791791`. It uses a Worker credential to reach the same archive. A branch push updates Vercel only. Keep the Site access policy and secrets in place.
- Commit `a25f66a9` incorporated main through `54783205` and regenerated the database references. The Google QA consent and Quran test fixture changes were also present on main at that point. Use the PR diff for the remaining scope.

## Verification

- Workset passed 41 Vitest tests, strict TypeScript and both build modes. All 69 selected Prototype account and navigation tests passed. The five compiler configurations cover all 663 tracked frontend TypeScript sources. Vite warns about the main chunk at roughly 533 kB before compression on the preview.
- On a 390 px phone viewport, Chromium requested an email link from local Supabase and opened it in a second tab using an isolated inbox. Both tabs reached the log. Reload, sign-out, denial for another account, an expired link at 320 px and the password option were checked. The branch preview served the shared Google and email actions. Live inbox delivery and Google consent still need the owner.
- Local Chromium at 390 and 1024 pixels used separate sessions with real local Supabase Auth, PostgREST and PostgreSQL. The phone saved Bench Press with an 8–10 range, 65 and 62.5 kg sets, a 40 kg drop, 120 seconds planned, 150 actual and a fatigue note. The second browser synced and exported those fields with the original fixture CSV. Signing out there left the first session active. An unrelated account was denied.
- All 36 Workset pgTAP checks passed, including Site and owner interoperability. A hosted owner-role transaction saved and re-read a test workout and rolled back. The follow-up query found zero test rows, revision 2 and all 900 imported workouts. The deployed branch returned HTTP 200 at `/workset/`.
- For a live check, sign in by email on the owner's phone, log a genuine session, wait for **Up to date** and refresh **History** on a second signed-in device. Compare the exercise, machine, rep range, loads, drop and actual rest. The local test used synthetic credentials. No personal login was attempted.

Run the [development checks](README.md#development) before pushing. See the [database guide](../../docs/database/README.md#regenerate-the-reference) for schema regeneration and [PR checks](https://github.com/usmaanalii/personal-tools/pull/274/checks) for the current GitHub results.
