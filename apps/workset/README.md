# Workset

[Data guide](DATA.md) · [Design archive](design-history/mobile-logging/README.md) · [Handoff](HANDOFF.md)

Workset is the mobile-first training log in Personal Tools. [Open the owner-only Site](https://workset-training-log.steelyhoneysuckle.chatgpt.site). See [the handoff](HANDOFF.md) for deployment status and [design decisions](DESIGN.md) for the original Gym Hero reference.

## Mobile v3 sample

Use `pnpm --filter workset dev --mode workset-v3` for the [v3 walkthrough](https://github.com/usmaanalii/personal-tools/pull/274#issuecomment-8250495419). The stacked branch `feat/274-workset-v3` builds this entry at `/workset/` in Preview. Look for **Sample data · Local only**. Start in a fresh private window. Closing all private windows discards the sample.

The sample opens only the `workset-v3-synthetic` IndexedDB database. It has no login, remote save, import or shared archive. Keep both Workset Supabase settings scoped to the parent branch. The regular build, standalone file and Site still use the original logger described below.

Run `pnpm --filter workset build:v3` followed by `pnpm --filter workset exec playwright test` with Chromium installed to check the built sample. These commands replace the local Prototype build’s `dist/workset` directory.

### Check logging and recovery

Use a fresh browser profile on the built v3 sample with IndexedDB and service workers enabled. Confirm **Sample data · Local only** and **Ready offline**. The offline worker ships only in the v3 build. Use HTTPS or loopback and keep the same profile when reopening. Closing the last private window can discard the sample.

Run `pnpm --filter workset exec playwright test --browser=all` after the build with Chromium, Firefox and WebKit installed. Each browser starts with isolated storage. The offline test logs Bench Press, reloads without a connection, saves a partial workout and closes the page before Continue. Reopening offline must show Lower A and exactly one saved Upper A. The component suite also simulates a rejected finish and checks that retrying queues one local operation.

- **Resume.** Settings → Warm-ups → Ask each time → Save defaults. Start workout → Include warm-ups → Log warm-up 1 → Add 30 seconds → Resume later. In Settings change warm-ups to Off and Rest timer to Custom (90 seconds). Save defaults → Resume workout. Expect 25 kg × 10 logged, 40 kg × 5 pending and the original extended countdown. New defaults apply to the following workout.
- **Log.** Tap a confirmed set to edit weight, reps or the note. Expand **Set options** for the unit, load basis, stack reading, added weight, measured rest, side, partials and rest-pause reps. Collapse the options and tap **Save set**. Reopen the set and check that your changes remain. Undo removes the last drop, set or skipped position on this exercise.
- **Finish.** After the first working set, look for **Finish** at the top right. Log the remaining sets and check it stays there. Choose **Additional set**, enter 45 kg × 8 with the note “Straps” and tap **Log additional set**. Tap **Finish**, resolve any load choices, then tap **Save & finish**. Check the fourth set and note in History. Progress links the heaviest set and total reps to the saved workout.
- **Advance.** Finish a partial Upper A. On Lower A, choose Skip workout → Confirm skip. Upper B should be next. Resolve Upper B and Lower B to return to Upper A in round 6. History groups all four outcomes under Base round 5.

On a phone, check that the numeric keyboard leaves the active action reachable. Use VoiceOver or TalkBack to check the pending warm-up, rest controls and next exercise. Discard only the temporary test profile when finished.

### Check the sample on a phone

**Setup.** Open the [stacked preview](https://personal-tools-preview-git-feat-274-workset-v3-usyyys-projects.vercel.app/workset/) in a fresh private window with JavaScript and browser storage enabled. Vercel may require project access. Look for **Sample data · Local only**. If Workset asks you to sign in or import an archive, stop and check the branch.

1. Inspect **Plan → Base → Upper A → Lat Pulldown**. Look for Tower 2, wide neutral, the multi-grip bar and a grouped 2.5 kg increase. Return to Today.
2. Tap **Start workout**. With warm-ups off, expect three planned 50 kg sets of 6–8 and zero logged. Reload once. Log set 1, **Drop on set 1 → Log drop** at 35 kg × 6, then log set 2. Decrease reps once and log set 3.
3. Choose **Finish → Save & finish**. Expect a partial Upper A, a 50 kg hold for round 6, and unchanged 85 and 45 kg targets. Reload before Continue. Lower A should be next in round 5.
4. Open **History → R5 · Upper A → Lat Pulldown → Set 3**. Increase reps to eight and choose **Save & recalculate**. Open **Earlier versions**. Revision 1 should still show 8/8/7. The drop stays under set 1. Total reps change from 29 to 30.
5. Choose **View progress → Why this load?**. Check 23 → 24 prescribed reps against R4 and three 52.5 kg targets from revision 2. Under Today, adjust Squat to 95 kg once and choose to resume 100 kg. Upper A should still show 52.5 kg.

**Cleanup.** Close the private session when finished. No account changes or archive cleanup are needed.

### Check equipment and variations

Use the v3 build containing **Switch**. If the button is missing after **Start workout**, check the deployed revision. Open a fresh private session for each row below. Confirm **Sample data · Local only** before logging.

**Set up each switch.** Tap **Start workout → Log set 1 → Drop on set 1 → Log drop**. Leave the defaults at 50 kg × 8 and 35 kg × 6. Choose **Switch → Machine → Tower 1 → Continue**. Check for 40 kg and one unchanged result. Wait for the logger to return before reloading.

| Choose                        | Check                                                                                                                                                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **This set only**             | Reload after 40 kg appears. Set 1 keeps Tower 2 and its drop. Tap **Log set 2**. Set 3 returns to Tower 2 at 50 kg.                                                                                                  |
| **All remaining sets**        | Tap **Log set 2**. Set 3 stays on Tower 1 at 40 kg.                                                                                                                                                                  |
| **Start a separate exercise** | Enter 2 sets and 10 reps per set. Tap **Start separate exercise → Log set 1**. After **Work 2 of 2** appears, reload. Check 40 kg × 10. Tap **Resume planned exercise** and check that set 2 is still open at 50 kg. |
| **Keep current setup**        | Check 50 kg, the drop, the rest timer and focus on **Switch**.                                                                                                                                                       |

**Review mixed sets.** After either of the first two paths, tap **Log set 3 → Finish**. Check for **Different setups used**. Tap **Save & finish** and wait for **Upper A saved**. Reload, then choose **History → R5 · Upper A · Partial → Lat Pulldown → View progress → Why this load?**. Each set identifies its tower. The next planned load stays at 50 kg.

**Check grip history.** In a fresh sample, tap **Start workout** and log all three sets at 50 kg × 8. Choose **Finish → Save & finish → Plan → Base → Upper A → Lat Pulldown → Setup**. Choose **Close** with neutral palms. Expect 55 kg and 8/8/7. Enter **Seat 4** under **Setup cue** and tap **Use setup**. Reopen **Setup → Wide**. Expect 52.5 kg and 8/8/8. Choose **Attachment → Parallel handle** and check that the grip is fixed at close neutral.

**Cleanup.** Close the private session to discard its sample.

### Check progression and adjustments

Start at `/workset/` on the v3 build with **Adjust once** on Today. Use a fresh private session for each check with browser storage enabled. Confirm **Sample data · Local only**, Upper A and warm-ups off. Stop if Workset asks for an account or an import.

1. **Independent sets.** Choose Plan → Base → Upper A → Lat Pulldown → Progression. Set Progress sets to Independently → Done → Today → Start workout. Log sets 1 and 2 at 50 kg × 8. Decrease reps once and log set 3. Wait for the round 6 weights, reload and check 52.5 / 52.5 / 50 kg. Finish → Save & finish → Progress → Why this load? identifies the sets that increase.
2. **Missing set.** Repeat the first check and tap Finish after set 2. Save & finish. Expect all three weights to hold at 50 kg.
3. **Higher result.** Start workout → Increase kg once → Log set 1. Log the two remaining sets at 50 kg × 8. Finish → Progress from my result → Save & finish. Check 55 / 52.5 / 52.5 kg. A second heavier set also gives the All heavier sets option.
4. **Plate confirmation.** Choose Lat Pulldown → Setup → Machine → Tower 1 → Use setup → Today. Start workout, log three 40 kg × 8 sets and finish. Check for 40 kg, 45 kg and Use 42.5 kg. Choose the last option. Save & finish → Progress → Why this load? shows a 40 kg stack and 2.5 kg plate.
5. **Adjust once.** Choose Lat Pulldown → Setup. Set Work kg to 87.5 → Use setup → Today → Adjust once → Decrease kg once → Resume 87.5 kg → Save adjustment. Start workout, log 85 kg × 8 / 8 / 7 and finish. Save & finish shows 87.5 kg. Repeat with Recalculate from this workout to get 85 kg. With three eights, both policies give 87.5 kg.

On a phone, repeat with VoiceOver or TalkBack. Check the selected rule, proposed loads and the decision required before saving. Close the private session to discard the sample.

## Log a workout

1. Open **Log** and tap a recent exercise or search for a movement. **Prefill** starts a scheduled session, saved template or recent workout. Expand **Workout details** to change the gym, date, purpose or notes.
2. Select the rep range, then enter actual reps and load. Set a rest target in seconds if useful. **Repeat set** copies the load, reps and drops. **Rest & add set** starts a timer for the next set.
3. Add 30 seconds to a running timer as needed, then tap **End rest** when the next set begins. The time measured from the start is independent of the timer goal. Expand the rest line to edit the plan, actual time or reason. A 150-second break on a 120-second plan shows **Rest 2:30 · +30s over 2:00**.
4. Change machines at the same gym when needed. Completed sets stay on the original equipment. Switching an untouched planned machine clears its loads. **Save workout** opens the session in History.

The Exercises screen keeps original labels for corrections. A movement describes the exercise and setup. Rep targets belong to that movement. The same rep range on another machine does not make the loads equivalent. History and charts retain units and separate machine identity. A drop belongs to a parent set.

Plans supports repeatable templates, blocks, deloads, one-off sessions, equipment trials and 1RM tests. Repeating a workout reuses rest targets without copying elapsed times or fatigue notes.

## Development

From the workspace root with Node 24, run the following commands.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm hooks:install
corepack pnpm --filter workset dev
corepack pnpm --filter workset typecheck
corepack pnpm --filter workset test
corepack pnpm --filter workset build
```

The React 19 app uses the workspace strict TypeScript configuration, shared UI controls and tokens, Tailwind, Vite, Zod and Vitest. History, overview and the profile editor use typed DOM renderers. The JS files are Node build scripts. In a fresh browser, open **Import & backup** and choose a Gym Hero CSV. A personal standalone build can preload an export.

```sh
corepack pnpm --filter workset standalone --csv /path/to/gym-hero-export.csv --out /private/workset.html
node apps/workset/sites-build.js /private/workset.html /path/to/site/dist/server/index.js
```

Omit the CSV option for a blank standalone file. Keep personal builds outside the repository. Standalone and local builds save to IndexedDB in that browser. Drafts stay in local storage. Export a JSON backup to move data between installations. Restoring replaces the saved archive, clears the draft and affects all synced devices on the hosted version.

## Vercel preview

[Open the Workset branch preview](https://personal-tools-preview-git-codex-workset-e84ac6-usyyys-projects.vercel.app/workset/). The Personal Tools preview builds Workset alongside Prototype when both `VITE_WORKSET_SUPABASE_URL` and `VITE_WORKSET_SUPABASE_PUBLISHABLE_KEY` are configured. These are public client settings, scoped to the Git branch in Vercel. Prototype uses a different QA database. Keep its environment variables unchanged.

Before testing a redesign on a new branch, verify which Supabase project the preview connects to. A separate branch can still write to the live archive. Use an isolated database with synthetic records until migration and recovery checks pass and the owner approves the switch.

**Sign in with email.** Enter the verified address linked to the archive and choose **Send sign-in link**. Open the newest message in the same browser on the same device. An email app’s built-in browser may need **Open in Safari** or **Open in Chrome**. If you start on your laptop, open the link there. **Sign in with Google** is also available for an identity linked to that same Supabase user. The password option remains available for an existing account.

**Redirect setup.** In the workout project's Supabase Auth redirect list, include the exact branch address `https://personal-tools-preview-git-codex-workset-e84ac6-usyyys-projects.vercel.app/workset/` with the trailing slash. Keep the Site URL unchanged. Other prototypes use a different QA project, so their registration workflow does not manage this entry. Use the stable URL for login. Remove its entry when retiring the branch.

Both apps use the shared Google button, email form and PKCE callback parser. Workset requests a link only for an existing account, removes sign-in parameters before exchanging the code, and checks the [archive owner](DATA.md#archive-ownership-and-access) on the server before opening local storage. A different signed-in user sees a switch-account prompt. Signing into the QA tools does not sign you into Workset.

Push to `codex/workset-workout-log` to update the branch preview. Open `/workset/` and sign in on each device. Use the same branch URL each time so the browser retains any unfinished draft. Check **Import & backup** for sync status and **Sign out on this device**. Signing out ends the session. Local records and the unfinished draft remain on the device, so use a trusted browser.

To test the build with an isolated database, set the two variables in the shell and run `corepack pnpm --filter workset build:vercel`. Serve `apps/prototype/dist` on localhost and open `/workset/`. The HTML and JavaScript contain no workout export. Opening the preview needs a connection for the initial ownership and source check. Once open, the logger saves changes locally during outages and retries sync on reconnect.

## Hosted storage

Read the [current save contract](DATA.md#current-save-contract) before changing the archive. The owner-only Site serves the bundled page and a same-origin GET/PUT endpoint at `/api/workset`. The Worker requires the platform identity header, checks write origins and uses server-only bindings `WORKSET_SUPABASE_URL`, `WORKSET_SUPABASE_KEY` (publishable) and `WORKSET_SYNC_SECRET`. Only the SHA-256 digest of the random deployment secret belongs in the singleton settings row. Never put a service-role key or sync secret in client code.

Use the existing Site checkout with its own project ID in `.openai/hosting.json`, omit static hosting and publish the built Worker through Sites private deployment. A Personal Tools Git push does not deploy that Site. The Site embeds the original archive for fast startup. Supabase holds the historical rows separately. The read RPC returns new workouts and settings including imported setup corrections, profile edits and plans. Replacing the CSV changes the archive used by the app and leaves the original historical rows intact.

While the app is open it saves locally first and retries on reconnection. Sync uses a revision check and merges independent changes. **Import & backup** shows status, retry and conflict choices. Export first before choosing one complete copy. Refreshing a page while fully offline requires a cached or downloaded build.
