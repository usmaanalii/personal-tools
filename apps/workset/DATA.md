# Workset data guide

Before changing how Workset saves history, check the [current save contract](#current-save-contract). Use the [mobile v3 prototype](https://github.com/usmaanalii/personal-tools/pull/274#issuecomment-8250495419) for navigation and the [agreed training behaviour](#agreed-training-behaviour) for data decisions.

The first two sections describe the existing database. The redesign, proposed records and migration still need implementation. The [earlier schema handoff](https://github.com/usmaanalii/personal-tools/pull/274#issuecomment-8235945929) includes a relationship diagram, example JSON and acceptance cases. Where its proposals differ, follow this guide. All examples here are fictional.

The [v3 sample](README.md#mobile-v3-sample) has a separate IndexedDB database. A single local transaction compares the sample version and writes either the new state or a conflicting copy. Finishing binds the frozen occurrence, results, recommendation and local operation to a revision and clears the draft together. Corrections append revisions and leave the original targets intact. A changed source revision invalidates an earlier one-off choice. This sample never submits an operation to either hosted client. The physical schema and remote write protocol remain open for engineering review.

### Equipment in the v3 sample

Plan saves a new prescription with each confirmed setup. Starting freezes the prescription and the planned target IDs. Each switch stores its scope, affected IDs, original setup, chosen setup and work weight. The last switch affecting a target determines its pending setup. Each confirmed result keeps the equipment used. Separate exercises have their own targets and results. They cannot complete the planned group.

The sample matches the physical station, exercise, role and variation independently of display names and fit cues. The Lat Pulldown editor offers the three sample stations and compatible grips from the walkthrough. Other exercise identities are covered by matching tests. The unresolved example in History is fictional. It supplies no load.

The synthetic inventory uses the station steps with two exceptions. Cable 4 jumps from 30 to 37.5 kg. Tower 1 accepts an occasional 2.5 kg plate on its 5 kg stack. Review stores the calculated target, selected stack, addition and affected set IDs separately. The sample has no gym inventory editor.

Plan versions the block override and cycle default. Start freezes the effective rule, the original targets and any valid one-off choice. Review applies the missing-set gate before calculating increases. Corrections keep previous revisions and ask again about higher results. The interactive example uses one bilateral group in kg. Tests also exercise multiple groups, separate sides, ordered bands, assistance, unknown labels and pound-based inventory.

### Workout recovery in the v3 sample

The synthetic split starts with Upper A in Base round 5. Lower A uses Squat, Upper B uses a separate Bench Press role and Lower B uses Deadlift. A finish or confirmed skip resolves one occurrence. History uses the latest revision per occurrence in split order. A correction queues another local operation for that occurrence. Rest days have no effect.

Each draft keeps the original start time, local date and time zone, prescription, active exercise, warm-ups and timer choice. The timer start plus its duration gives the deadline. Ending a timer records the end time for the following set. With the timer off, measured rest stays empty unless entered. Logging and editing preserve the result unit, basis and ordered drops. The sample reports rest-pause and extra partials separately. It groups volume by unit and load basis and compares prescribed sets within the same role and setup.

Only the synthetic build registers the worker at `/workset/offline.js`. Its network fallback covers the exact sample entry and bundled script and style URLs. The queue holds local operation identifiers alongside the records in IndexedDB. There is no upload, acknowledgement or second-device recovery. Browser storage eviction or clearing the profile removes the sample.

## Archive ownership and access

The [training migration](../../supabase/migrations/20261229075206_workset_training_sync.sql) creates one archive. The [owner migration](../../supabase/migrations/20261229184831_workset_owner_sync.sql) links its settings row to Supabase Auth. Two clients share the same revision, workouts and database functions.

| Client                       | How it gains access                                                                                                                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Vercel preview](owner.ts)   | The signed-in user's ID must match `prototype_workset__sync.owner_id`. Row level security denies other accounts.                                                                                   |
| [Owner-only Site](worker.ts) | The Site restricts access to its owner. Its Worker supplies a separate deployment credential. Supabase checks it against a provisioned digest. The publishable key alone grants no archive access. |

Provision the verified Auth user ID in `owner_id` on the existing singleton. Store the original UTF-8 Gym Hero CSV compressed with gzip and encoded as base64 in `seed_gzip_base64`. The preview decompresses it. The Site embeds a private copy. Neither client can overwrite the owner mapping or protected seed. Keep the export, personal builds, account identifiers and credentials outside Git. See [hosted storage](README.md#hosted-storage) for deployment and secret handling.

**Deleting the linked Auth account clears the owner mapping.** The foreign key uses `ON DELETE SET NULL`. The deleted account loses access through the preview. The archive, imported history and independent Site access remain intact. To retire the archive, export and verify a recoverable copy, disable both access paths and have the database owner explicitly remove the workout rows and singleton.

## Current save contract

**Send the complete settings and local workout list to `prototype_workset__save`.** A successful save replaces settings, upserts the submitted local workouts and deletes every omitted local workout in one transaction. A stale revision returns a conflict. A current revision with an incomplete list can still erase history.

For example, if the archive holds local workouts A and B, saving only an edited B removes A. Never pass a filtered history view, a single page or a partial restore to this function. Introduce a per-workout write path before allowing clients to save from partial reads. The [database tests](../../supabase/tests/database/workset/sync.test.sql) exercise omission, stale writes, imported-row protection and both access paths.

| Data                                             | Current behaviour                                                                                                                                                                                                             |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prototype_workset__sync`                        | One revision and JSONB settings for plans, equipment, profiles and corrections to imported records. The protected seed is a separate column.                                                                                  |
| `prototype_workset__workouts`                    | One JSONB record per ID, with source and order. The read function returns local workouts with settings once initialised. Imported rows survive local snapshot replacement.                                                    |
| [Active CSV](app.tsx)                            | An absent `csv` property uses the seed. Explicit `null` selects no import. A supplied CSV replaces the active source. Reconcile the seed, replacement CSV and imported rows before combining records.                         |
| [Device state](sync.ts) and [backups](backup.ts) | Saves go to the browser first. Drafts stay on the device. Reconcile independent changes on reconnect. A restore replaces the archive and clears the draft. Export before choosing a complete copy during conflict resolution. |

The current [model](model.ts) reuses exercise and set records in templates and workouts. [Prefill](draft.ts) can populate loads before the lifter confirms a set. During migration, preserve the original records and treat historical confirmation as unknown.

## Agreed training behaviour

### Plan and rounds

Each macrocycle contains ordered blocks. A block owns a target round count and an ordered split of workouts. One pass through that split completes a round. Completing Upper A, Lower A, Upper B and Lower B over eight days still counts as one round. Store the actual dates separately. Rest days leave the same workout next. The earlier weekday schedules are superseded.

Keep target rounds, completed rounds and block status separate. Base stays active at 13 of 12 until the lifter confirms Finish. Build can start explicitly at round 1 with a different split and target. Preserve the previous block when carrying exercises into an editable draft.

A **slot** identifies a recurring exercise within a workout. Upper A Bench and Upper B Bench can have different targets and rules. A **cycle role** links slots that intentionally continue the same exercise across blocks. In Plan, choose a cycle default or a block override and preview the effect before saving. A block override takes priority. Apply version changes from their effective round and freeze the rule used at Start.

| Action        | Effect on the split                                                      | Effect on progression                                                                                  |
| ------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Resume later  | Keep the draft and current occurrence open.                              | None until finish.                                                                                     |
| Save & finish | Advance once, including after a partial workout.                         | Evaluate each completed exercise independently. Incomplete and unstarted exercises keep their targets. |
| Skip workout  | Record an explicit skip. Advance once and count the workout as resolved. | Keep every target. A skip contributes no training volume or performance evidence.                      |

A round ends when every planned workout has been finished or skipped. Show finished, partially finished and skipped workouts separately. A missed exercise provides no evidence of a failed attempt. Save and advance together even if the app closes before the lifter taps Continue.

### Starting loads and rep scheme changes

Copy planned settings into an editable draft. A copy starts a separate role unless the lifter explicitly continues the previous one. Use the following rules before starting the block.

| Situation                                                   | What to show and confirm                                                                                                                                                                              |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Same role, variation, compatible setup and unchanged scheme | Prefill the latest earned target. Exclude temporary overrides. Allow a percentage reduction across the block, then individual edits. Show the previous finish and confirm the starting loads.         |
| New rep scheme on the same variation                        | Keep exercise and variation history. Show previous performance in the selected rep range with its setup and role. Require confirmation of the new starting weight, even if no matching results exist. |
| New variation or incompatible equipment                     | Require a starting load. Returning to a known combination restores its own eligible history.                                                                                                          |
| Freestyle trial adopted into Plan                           | Show trial results and prior history for that variation. Confirm the starting load and progression rule. Keep the trial intact.                                                                       |

For example, Base ends with 85 kg for 8/8/8 on Bench Press and earns 87.5 kg for 3 × 6–8. With the same scheme, a 10% reduction gives 78.75 kg. If that weight is unavailable, offer supported choices and record the lifter's selection, such as 77.5 kg. Keep the earned value, reduction, calculated load and confirmed start separately.

If Build changes to 3 × 10–12, show previous 10–12 performance for that variation, such as 72.5 kg for 12/11/10. Keep the 6–8 results and the 87.5 kg suggestion attached to the old prescription. Save the confirmed starting weight on a new prescription version. Apply the same rule to scheme changes within a block.

### Exercise identity and progression

| Concept           | What belongs here                                                                                                                                                                                                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Family            | Bench Press groups related lifts for browsing.                                                                                                                                                                                                                  |
| Exercise          | Stable ID, resistance, implement and orientation. Flat Barbell Bench Press, Incline Barbell Bench Press, Flat Dumbbell Bench Press, Incline Dumbbell Bench Press and Smith Bench Press are individual exercises. Distinguish free weights, cables and machines. |
| Variation         | Grip width and palm orientation, attachment type and count, cable and stack count, limb mode, coordination, body support and precise angle. Only store combinations the lifter uses.                                                                            |
| Station and setup | Register each physical machine under its gym, even for identical models. Link it to the exercises it supports. Keep seat, pad, pulley, bench notch, load convention, available increments and setup notes with the equipment configuration.                     |
| Rep scheme        | Reuse a fixed target or range across lifts. In “Bench Press (6–8)”, 6–8 belongs to the scheme. Use ordered groups for working sets, top sets and back-offs.                                                                                                     |
| Execution         | Tempo by phase, pause location and duration, range of motion and technique cues. Distinguish a pause during a rep, rest between sets and rest-pause mini-sets.                                                                                                  |

**Every distinct grip and attachment has independent load and progression history across all exercises.** Keep separate histories for physical machines too. Width and orientation can change independently on the same bar. Rope and straight-bar pushdowns are variations of Cable Triceps Pushdown. Both may use the same rule, but only the matching variation supplies results for an increase.

For example, with three sets of 6–8 and a 2.5 kg step, wide neutral pulldowns at 50 kg for 8/8/8 earn 52.5 kg. Close neutral at 55 kg for 8/8/7 holds 55 kg. Returning to wide neutral on the same tower and bar resumes 52.5 kg.

Use structured selectors in Plan and Freestyle. Display the active variation and machine in Progress. A rename, reorder or note edit must preserve identity. Keep unknown grip, machine or load basis unresolved until confirmed. Review ambiguous import labels such as “single” before assigning a variation.

### Which changes separate histories

Keep independent loads and progression for each deliberately configured combination. Match the intended role, exercise, variation and compatible equipment. Reuse the same variation across rep schemes.

| Dimension            | Distinctions to preserve                                                                                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Angle                | Each incline or decline angle. When degrees are unknown, identify the bench and position. Adding the measured angle later preserves the history.                                                                                                           |
| Execution            | Single limb, both simultaneously or alternating. Record left and right results within the exercise.                                                                                                                                                        |
| Position and support | Body position, orientation and support, including chest or back support.                                                                                                                                                                                   |
| Stance               | Width, foot placement, rotation, alignment and heel elevation.                                                                                                                                                                                             |
| Tempo and pauses     | Default to unrestricted tempo. Preserve prescribed phase timings, explosive intent and each pause's position, phase, duration and frequency. Represent equivalent pauses entered through either editor once. Incidental slowing has no effect on identity. |
| Range of motion      | Full range and each prescribed partial range have their own histories. Additional partials belong to a logged set.                                                                                                                                         |
| Resistance           | Bodyweight, weighted, machine-assisted and band-assisted exercises have separate histories. Changing the amount of assistance continues that history.                                                                                                      |
| Leverage             | Deliberate cable angles, resistance settings and loading positions. Record the weight on each loading horn when using several.                                                                                                                             |
| Muscle emphasis      | A classification unless the lifter explicitly designates a separate variation. Technique notes and minor fit adjustments such as seat height preserve history.                                                                                             |

### Equipment and available loads

Register the actual ordered stack positions, labels and units on each machine. A numbered position can stand on its own when the load is unknown. A proposed photo import would extract editable labels for review. Require confirmation before using them. A photo alone cannot establish effective resistance.

Register supplementary weights and quantities once per gym. Link compatible machines and record availability per machine. Always available weights can contribute to suggested combinations. Ask before relying on occasional weights and exclude unavailable ones. Store the actual stack selection and additions separately, for example 50 kg plus 2.5 kg.

Choose a fixed increment or a step through the equipment's available positions. A machine may step from 30 to 37.5 kg. Whenever a calculated weight is unavailable, show feasible alternatives and require confirmation, including after a block reduction. Preserve the calculation and the confirmed configuration.

For assisted exercises, progression reduces assistance. A qualifying 40 kg assisted pull-up with a 5 kg step earns 35 kg assistance. Order bands by assistance when exact loads are unknown. Keep bodyweight, added load and assistance separate.

### Today, History and Progress

- **Start or resume.** Open the active draft first. Starting a planned workout freezes its targets and creates zero results. Show all sets for the current exercise. Only logging confirms a set. Support undo, correction, per-set changes and drops linked to their parent.
- **Switch setup.** Ask every time. Apply the change to this set only, all remaining sets or a separate exercise with its own targets. Preserve logged sets. Record the affected target IDs and restore the previous setup after a single-set switch. Cancel leaves the plan intact. Keep performance evidence separate across setups.
- **Warm-ups.** Offer Use plan, Ask each time and Off. Save the resolved choice at Start. Changing the preference preserves the plan, active workout and history. Skipping warm-ups never blocks completion.
- **Rest.** Offer planned rest, a custom timer or Off before and during training. Save a session choice separately from the default. Preserve the timer deadline across navigation. Associate measured rest with the following set. Leave unmeasured time blank, including when using an independent watch.
- **Finish.** Keep the next workout distinct from the next appearance of the lift. After Upper A, Lower A is next while Upper A Bench returns next round. Changing the upcoming Squat target leaves Bench unchanged.
- **History.** Group planned workouts by block and round with actual dates. Show recorded sets, unit, equipment, drops, rest and notes. Preserve the rule, target and explanation that applied when training began.
- **Progress.** Browse by exercise. Compare the selected role, variation and compatible setup across rounds or explicitly linked blocks. Keep Upper and Push separate. Show rep changes at equal loads and rep context when weights differ. For mixed loads or unequal set counts, show individual sets without claiming a gain. Link heaviest-set and total-rep trends to the underlying sessions.

### Results and statistics

Keep every logged result visible in the session. Apply these rules to finished training. Freestyle trials remain separate.

| Result                               | Standard volume and reps | Working set count | Personal records | Automatic progression |
| ------------------------------------ | ------------------------ | ----------------- | ---------------- | --------------------- |
| Prescribed working set               | Yes                      | Yes               | Yes              | If eligible           |
| Additional working set               | Yes                      | Yes               | Yes              | Never                 |
| Drop attached to a parent set        | Yes                      | No                | No               | Never                 |
| Warm-up                              | No                       | No                | No               | Never                 |
| Additional partial reps within a set | No                       | No                | No               | Never                 |

Exclude warm-ups from **all** statistics. Preserve each drop's sequence, weight and reps. Track additional partials separately by range and count. Nine full reps plus three lengthened partials count as nine towards a ten-rep target. When the prescription itself specifies lengthened partials, ten matching reps count as ten for that variation.

### Progression by set group

First check that the exercise is complete. A missing required working set holds all its targets, including independently progressing sets. Additional sets cannot fill a missing set, rescue a missed target or block an earned increase.

Each prescribed group has its own rule. A top set can progress on its own while the back-off sets progress together.

- **Method.** Fixed holds the target. Linear increases require the prescribed minimum reps by default. The lifter can disable that requirement per group. Double progression requires the upper rep target.
- **Set scope.** Together requires every prescribed set in the group to qualify. Independent evaluates each prescribed set against its own target. Keep a stable identity for each set across appearances.
- **Side scope.** Default to one weight and separate left and right reps. Both sides must qualify to increase together. Independent sides can earn different loads. Combine either side policy with either set scope.

For example, a lifter starts at 80 kg for three sets of 6–8. Double progression uses a 2.5 kg step. The next targets depend on the set scope.

| Logged working sets                                       | Together (kg)      | Independent (kg)   |
| --------------------------------------------------------- | ------------------ | ------------------ |
| 8/8/8                                                     | 82.5 / 82.5 / 82.5 | 82.5 / 82.5 / 82.5 |
| 8/6/6                                                     | 80 / 80 / 80       | 82.5 / 80 / 80     |
| 8/8 with the third set unstarted                          | 80 / 80 / 80       | 80 / 80 / 80       |
| 8/8/8 with the last load reduced to 75 kg during training | 80 / 80 / 80       | 82.5 / 82.5 / 80   |

Compare each set to its own prescription even when planned loads differ. A mid-workout reduction cannot earn an increase for that set. When the lifter exceeds the prescribed weight, ask how to proceed. Offer planned progression, adopt the performed weight, progress from the performed weight or enter a custom target. Apply the choice across the affected sets or individually. Preserve each actual load and decision.

### Suggestions and one-off adjustments

For Bench Press with three working sets progressing together at 6–8 reps and a 2.5 kg step, double progression holds at 85 kg after 8/8/7. Correcting the last set to 8 earns 87.5 kg. Show the qualifying sets and rule version under **Next workout** in Progress and **Why this load?** in History.

**Ask at every one-off target adjustment how the following appearance should progress.** If the lifter changes 87.5 kg to 85 kg once before training, show the prior value and require a choice before saving.

| Answer recorded on this adjustment                                | After 85 kg × 8/8/7 | After 85 kg × 8/8/8 |
| ----------------------------------------------------------------- | ------------------- | ------------------- |
| Resume the earned target (`resume_unadjusted`)                    | 87.5 kg             | 87.5 kg             |
| Recalculate from the adjusted workout (`recalculate_from_actual`) | 85 kg               | 87.5 kg             |

Keep the original suggestion, selected target, following policy and actual results separate. Cancel preserves the existing choice. At Start prefer a valid adjustment, then a valid suggestion, then the configured starting target. Recheck changed evidence before applying an old choice. Permanent changes belong in Plan.

### Freestyle between blocks

Every freestyle session opens empty. Enter each exercise, variation, machine and result manually. Never suggest trials, prefill alternatives or swap exercises automatically. Keep any number of trials in History, outside planned rounds, progression and trends. Let the lifter keep, tweak, replace, add or defer a choice for the next draft. Only an explicit action starts the next block.

Freestyle covers breaks between blocks. Dedicated deload rounds within a block are deferred.

### Training preferences across devices

Sync all training preferences with the account, including warm-ups, default rest timers, weight units and progression defaults. Make the same gyms, equipment and exercise configurations available on every signed-in device. Keep notification permissions, offline caches and other device-specific settings local.

Changing a default affects future workouts. When resuming a draft on another device, restore the workout's chosen warm-ups, timer deadline and targets even if the account defaults have since changed. The receiving device uses its own permissions for alerts.

### Draft recovery

Support one active workout per account. Save each change locally first, allow full offline logging and sync revisions to the cloud in the background. A second device can resume from the latest synced revision. Keep unsynced edits on the originating device. If two offline copies diverge, retain both for reconciliation and prevent a second active workout from replacing the first silently.

Restore the workout position, frozen targets, pending sets, results by side, warm-up choice, switches, adjustments, drops, extra sets, partial reps, notes, start time and rest deadline. Keep drafts out of completed statistics and progression. A failed local finish must leave the draft recoverable. A successful offline finish queues the save and advances locally once. Retrying or receiving a delayed acknowledgement must never advance it again.

## Proposed records for implementation

Use stable IDs scoped to the authorised archive. Keep independently referenced records relational. Ordered groups, frozen targets and set results can use validated, versioned JSONB. Validate nested IDs against the exact revision when writing.

| Record                                      | Relationships and constraints                                                                                                                                                                                                                           |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Macrocycle, block, split workout            | Parent IDs, order, status, target rounds, dates and revision. Retain earlier split order for recorded rounds.                                                                                                                                           |
| Cycle role, slot                            | Link each slot to a workout and role. Keep an optional source slot for copies. Never infer continuity from names or positions.                                                                                                                          |
| Rule version                                | Scope to role and group, with optional block override. Record effective round, method, minimum requirement, set and side scopes, direction, increment type, amount and unit. Resolve the latest applicable version within scope.                        |
| Exercise, variation, station, setup version | Link a variation to its exercise and a setup to an allowed exercise/station pair. Keep archived hardware identifiable. Match comparable load conventions, equipment, execution and units within the intended role.                                      |
| Gym, equipment and supplementary weights    | Each station belongs to a gym. Version its load options and the compatible inventory links with availability. Preserve the configuration used to calculate a load.                                                                                      |
| Rep target, scheme version                  | Store exact targets as equal minimum and maximum reps. Each ordered group has a stable ID, role, set IDs, rep target and planned rest. A private edit creates a new version.                                                                            |
| Prescription version                        | Bind slot, variation, execution, setup and scheme from an effective block and round. Reference the resolved group rules and starting loads by set and side. Keep prior versions for history.                                                            |
| Starting load                               | Record source prescription or trial, optional earned load, percentage change, calculated value, equipment choice and confirmed start per target. Evidence from a different rep range is reference only.                                                 |
| Occurrence, item, target                    | One occurrence per block, round and split workout. Record its outcome, including skips. Bind each planned item to its slot once. Each frozen target references the item, prescription version, group, prescribed set, applicable side and rule version. |
| Training preferences                        | One versioned record per account for training defaults. Reference configured equipment and exercises by ID. Keep device permissions and technical settings out of the sync payload.                                                                     |
| Draft, draft revision                       | One active draft per account, with local revision, last synced revision and recoverable conflicts. Freeze start choices and targets. Link changes to affected target IDs, including switch scope and timer state.                                       |
| Workout, workout revision                   | Bind a planned occurrence at most once. Allow imports and freestyle without that link. Store timestamps, local date, zone, purpose, start snapshot and ordered confirmed results. Append corrections or explicit deletion markers.                      |
| Freestyle interval and trial                | Link sessions to the interval between blocks. Record any explicit adoption and destination slot separately from the original trial.                                                                                                                     |
| Result                                      | Stable ID, kind, actual variation and setup, measured rest, notes and ordered child drops. Link each prescribed result to the relevant frozen targets. Keep additional sets distinct.                                                                   |
| Load and reps                               | Preserve decimal load, kg or lb, total, per-hand or per-side basis, stack readings and load components. Store reps in the prescribed range of motion and additional partials by type and side. Distinguish zero, missing and skipped.                   |
| Suggestion                                  | Reference the target and revision, source workout revision, qualifying results, rule version, raw and available loads, reason and algorithm version. Deduplicate by target and input key. Preserve superseded explanations.                             |
| Adjustment                                  | Store affected target IDs, choice revision, optional matching suggestion, prior and selected loads, units, scope, reason, following policy and cancellation state. Reject stale edits.                                                                  |
| Sync operation and receipt                  | Scope operation IDs to the authorised archive. Keep the request identity, expected revisions and accepted result so identical retries return the same receipt.                                                                                          |

For the selected rep range, look up the variation's results through the prescription version in force when each set was logged. This keeps a set of ten against a 6–8 target in its original context. Keep the complete variation history accessible, including imports with an unknown prescription.

Derive round progress, next workouts, exercise comparisons and trends from accepted records. Retain suggestions shown or used. A correction invalidates affected open suggestions and flags stale adjustments for review. Keep past starts intact.

## Mobile v2 integration checks

- In Plan, change Bench Press from 6–8 to 10–12. Show matching history and confirm the new start. In History, verify the old target, actual sets and earned suggestion still agree with the old scheme.
- In Today, log 50 kg for 8/8/7 on Tower 2 with a wide neutral grip and add a drop. With grouped double progression at 6–8, hold 50 kg. Correct the last working set to 8. Expect 52.5 kg for the next Upper A. Lower A stays next. Verify the same evidence in Progress.
- Switch grip after set one. Check each switch scope and cancellation. Returning to the original setup restores its own eligible load. A warm-up, a drop or a different setup cannot supply a missing qualifying set.
- Finish a partial workout offline. Close before Continue, reopen and reconnect. Verify one finish, one advance, preserved targets for unfinished exercises and recovery on a second device after sync.
- Start a workout with warm-ups and a two-minute rest timer on one device. After sync, set warm-ups to Off and default rest to 90 seconds on a second device with notifications disabled. Resume there. Check that the original warm-up choice and timer deadline survive and notifications stay disabled. After finishing and syncing, start a new workout on the first device and verify the new defaults.

## Migration and recovery safeguards

1. **Prove recovery first.** Inventory both clients, existing backups, offline devices and pending edits. Restore a private snapshot in isolation. Include the singleton, protected seed, imported and local rows, profiles, corrections, plans, drafts and merge bases. Check both existing [backup formats](backup.ts).
2. **Reconcile the import.** Preserve original bytes, file digest, source identity, logical row references, labels, dates, units, missing fields and repeated sets. Return the existing receipt for the same file. Across exports compare source workout IDs and ordered contents. Review ambiguous matches. Keep mappings and manual corrections versioned. Account for every row, including workouts without sets. Never invent historical confirmations or rules.
3. **Add per-workout saves alongside the old path.** Commit the workout, occurrence binding, provisional preview and queued operation together on the device. Clear the draft only on success. Distinguish pending, synced and conflicted changes. Keep choices tied to the calculation shown.
4. **Handle retries and races.** Authorise the archive and check the operation ID, payload and expected record revisions in one server transaction. Return the prior receipt for identical retries. Reject changed payloads under the same ID. Prevent double completion and duplicate increases. Keep both drafts on a conflict. Replay pending changes over refreshed state.
5. **Rehearse the switch.** Repeat the backfill with zero duplicates. Compare IDs, order, dates, units, sets, links and corrections. Test two devices, lost acknowledgements, stale adjustments, explicit deletion and a partial history read. Check both access paths and denial for unrelated accounts.
6. **Switch both clients safely.** Block legacy saves and direct mutations before enabling partial reads. Reconcile the final changes and keep outdated clients read-only. A branch push updates the preview alone. After new writes, preserve and replay the journal during recovery so rollback retains acknowledged changes.

Use synthetic fixtures for the [design checks](#mobile-v2-integration-checks). Follow the [shared database guide](../../docs/database/README.md#regenerate-the-reference) when changing schema objects or access rules.

## Synthetic sync rehearsal

### Check finish choices without a database

Build the rehearsal with the Vite command in step 3 below. From the workspace root run `WORKSET_REHEARSAL=1 pnpm --filter workset exec playwright test finish-review.e2e.ts --browser=all`. The [fixture](v3/finish-review.e2e.ts) uses a simulated sync endpoint and blocks service workers in these tests so WebKit sends requests to the fixture. Use the separate two-profile checks below for service-worker and database coverage.

For an interactive check, replace `--browser=all` with `--debug` and pause when History opens. Use a fresh profile for each case.

1. Run the test with `--grep 'using this device'`. In **Upper A**, tap **Review**. Compare the synced eight reps with seven on this device at 50 kg. Neither result starts selected. Choose **This device** and **Keep 50 kg × 7**. Wait for **Synced** and reload. Expect Lower A next and one partial Upper A showing seven reps. Repeat with **Synced** and **Keep 50 kg × 8**. If the prescriptions differ, only the synced result can be selected.
2. Use `--grep 'unselected skip'`. Choose the seven reps over the synced skip. Tap **Undo** beside **Saved**, then **Review**. The skip and seven reps should both be available again.
3. Use `--grep 'one of two workouts'`. Resolve Upper A and check the count drops from two to one. Open Lower A, choose **This device** and **Keep skipped**. After sync and reload, expect Upper B next. History should show seven reps for Upper A and a skip for Lower A.

Close the test profiles and run `pnpm --filter workset build:v3` to restore the sample build.

### Rehearse the switch on a populated archive

From `apps/workset`, with Docker running and the Supabase Postgres image `public.ecr.aws/supabase/postgres:17.12.0.006` available, run `WORKSET_POPULATED=1 pnpm test backup.test.ts`. The database tests require explicit opt-in. Each database runs in a new disposable container with networking disabled and no host mounts. Docker removes it on exit. No Supabase project, personal files or credentials are needed.

The [test](backup.test.ts) loads [synthetic roles](v3/rehearsal/roles.sql) and the two legacy migrations. Run [journal.sql](v3/rehearsal/journal.sql) through psql with `ON_ERROR_STOP=1`. It refuses a pre-existing singleton or workout rows before loading the optional synthetic fixture. Only the test supplies `workset_fixture`. It writes two ordered workouts and a plan through the legacy owner save alongside an imported row and a placeholder seed. The switch blocks legacy writes and captures the recovery copy in the same transaction.

The [access checks](v3/rehearsal/populated.sql) reject an unrelated account and a Site request without a key. Neither authorised role can replace the snapshot or delete local history. The owner commits a finish. A Site retry in a new transaction must return the same receipt. The test combines the private export with a separate device draft, then replays the journal twice in memory. Expect the original records in order, unchanged settings and import, the device draft and exactly one new finish.

### Restore into a second database

The same command also tests a second database after Docker removes the first. The test validates the exported snapshot and journal with `restoreRollback`. It copies the original workout rows because the app fills in missing gym, planned session and purpose fields when it reads a legacy record. Keep those fields absent when the source omitted them.

The destination provisions synthetic access separately and replays the accepted events in order. Before a retry, the owner and Site must read the original snapshot, import and committed finish without the validator credential. Only the owner may read the seed column. The Site then retries the finish through the authorised write path and must receive the original receipt.

These tests use simulated database claims. The hosted clients, identity providers and private export storage still need separate verification. Keep this SQL outside deployment migrations.

### Recover both clients after offline writes

Run from `apps/workset` with synthetic data only. Prepare two successive empty local Supabase projects using [the disposable setup](#check-both-profiles-with-a-disposable-database). Run the two migrations, journal and checks, then sign up a fictional owner. Skip provisioning the singleton because the restore inserts it. For each project refresh the three test credentials and set `owner` to that project's synthetic user UUID and `db` to its local database container name. Build the rehearsal before starting the browsers.

1. Run `tmp=$(mktemp -d)` and `WORKSET_POPULATED=1 WORKSET_SYNTHETIC_EXPORT="$tmp/restore.json" pnpm test backup.test.ts`. The test writes a new file only after comparing the restored archive with its source. Keep this directory outside the checkout.
2. Restore the first project and run one Chromium journey. Both clients must open Lower A with one Upper A at 50 kg × 8 / 8 / 8. The Site skips Lower A offline, reloads and reconnects. The owner skips Upper B. The Site should reopen on Lower B.

```sh
restoreWorksetFixture() {
  docker exec -i "$db" psql -U postgres -d postgres -XqAt -v ON_ERROR_STOP=1 \
    -v local_owner="$owner" -v restore="$(cat "$tmp/restore.json")" \
    -v finish="$(jq -c '.events[0]' "$tmp/restore.json")" "$@" < v3/rehearsal/populated.sql
}
restoreWorksetFixture
WORKSET_RESTORED=1 pnpm exec playwright test sync.e2e.ts --grep 'both clients reopen' --browser=chromium
```

3. Capture the three acknowledged changes before discarding the first project. The backup test compares them with the original finish, replays them in another empty database and checks that retrying the finish returns receipt 1. Stop on any failure.

```sh
docker exec "$db" psql -U postgres -d postgres -XqAt -v ON_ERROR_STOP=1 -c \
  "select jsonb_build_object('cursor',max(cursor_id),'events',jsonb_agg(operation order by cursor_id)) from public.workset_rehearsal_events where scenario='default'" > "$tmp/feed.json"
WORKSET_SYNTHETIC_ROLLBACK="$tmp" pnpm test backup.test.ts
```

4. Prepare the second project and refresh the variables. Run `restoreWorksetFixture -v later_feed="$(cat "$tmp/feed.json")"` and `WORKSET_RESTORED=3 pnpm exec playwright test sync.e2e.ts --grep 'after rollback' --browser=all`. Both new profiles must show Lower B next, two skips and exactly one recovered Upper A. The browser reads the training journal. SQL checks the separate legacy rows, protected seed and import.
5. Discard only the disposable projects and synthetic files, unset the test credentials and restore the local sample with `pnpm build:v3`.

### Deployment boundaries

The [staging handler](v3/rehearsal/site.ts) accepts same-origin JSON POST requests at `/api/rehearsal`. Each instance serves one synthetic journal. Local tests use loopback Supabase. With `target: 'qa'` the server uses the fixed QA project and omits the local scenario header. The Auth path forwards the bearer token for database verification. The Site path checks the owner identity and supplies its own key. Both rebuild the database headers from server configuration, validate proposed writes against the accepted history and return private, uncached responses. A database rejection keeps its status and drops the error body. A connection failure returns 503.

The [staging migration](../../supabase/migrations/20270102125027_prototype_workset_staging.sql) creates an empty, separate journal. It leaves archive permissions and legacy saves unchanged. Provision one synthetic Auth owner and the SHA-256 digests of two independent random secrets. Both clients require the server validator. The Site also needs its own key. Keep both secrets on the server. Deleting the staging owner removes the staging credentials and events. Restart both handlers and use fresh browser profiles before reusing the journal with a new owner.

Run `supabase test db supabase/tests/database/workset` locally to check access, retries, conflicts and deletion. The [staging tests](../../supabase/tests/database/workset/staging.test.sql) roll back their fixtures. Never run the loopback rehearsal SQL on shared QA.

Run `pnpm --filter workset test worker.test.ts` for the HTTP contract. The two-profile checks below use the same handler with local Auth and a simulated Site identity. The fixture supplies the credentials on the server. Keep this handler off public routes. Hosted QA needs an authenticated client session, a provider-controlled Site identity header and server-only bindings.

The rehearsal keeps one archive. Each receipt references its singleton, so replacing the singleton cannot strand the old journal. Unlinking the Auth account preserves the archive and independent Site access. Only a server with the validator credential may write or select a separate test journal. The normal read uses the default journal after checking the owner or Site credential. Keep the validator on the server and omit the test scenario selector from any hosted contract.

The hosted preview still uses device storage. The private Site still uses whole-archive saves. Before switching either, verify that the hosted owner session and the Site's trusted identity reach the same archive, the server checks prescriptions against the accepted history, and older writers are blocked. Rehearse conversion and rollback through both deployed builds on isolated data. The local Site identity is simulated. Local verification cannot establish that a hosting provider strips client-supplied identity headers.

### Hosted synthetic rehearsal

Use a dedicated protected Vercel preview and a separate owner-only QA Site. Leave the regular preview and private training Site alone. From `apps/workset`, run `node --test v3/rehearsal/package.test.mjs`, then `node v3/rehearsal/package.mjs "$out"` with a fresh temporary directory. The output contains the Vercel project in `preview/` and the Sites Worker in `site/worker/index.js`. Run `WORKSET_QA_BUILD="$out/preview" pnpm exec playwright test finish-review.e2e.ts --grep 'dedicated QA' --browser=all` to check the client with intercepted responses.

Confirm access protection before uploading the app. A new Vercel project can assign its first deployment to production. Use an inert first deployment, check the default domain and explicitly target Preview for Workset. Verify the deployment target and anonymous access before signing in.

Both servers need `WORKSET_QA_KEY` (publishable) and `WORKSET_QA_VALIDATOR`. Scope the temporary synthetic Auth session `WORKSET_QA_TOKEN` to Preview only. Anyone admitted to that preview can act as the synthetic owner. On the owner-only Site, bind `WORKSET_QA_SITE_KEY` and set `WORKSET_QA_OWNER` to the digest shown at `/workset/identity` when signed in as the owner. The account ID from the access list differs from the Site visitor ID. Redeploy after binding changes.

Open `/workset/` on both deployments. Start Upper A on the preview, log 50 kg × 8 and wait for **Synced**. Open the Site, log two more sets at the same load and reps, then choose **Finish** and **Save & finish**. Reload the preview and check for Lower A and one 50 kg × 8 / 8 / 8 in History. Check receipt reuse before and after restoring the staging journal. Skip Lower A on the preview. Reload the Site and expect Upper B and one skip.

Remove the temporary Auth account and verify its staging row and events are gone. Remove the preview deployment and its bindings. Clear the Site bindings and redeploy to lock the Worker. Use fresh profiles on the next run. Restoring the staging journal alone does not exercise legacy archive conversion or production sign-in.

### Rehearse rollback after new saves

Run `pnpm --filter workset test backup.test.ts v3/migration.test.ts` from the workspace root. The tests use synthetic snapshots in memory. They need no credentials, private files or database.

Give [restoreRollback](v3/recovery.ts) a v3 snapshot with its archive and the full ordered journal from the same rehearsal. Capture the final cursor independently from the event list. Counting the supplied events cannot detect a missing tail. The snapshot's accepted history must match the beginning of the journal. The helper checks import receipts and record revisions, then returns a new snapshot. It never writes to either client.

Replay the same journal twice. Expect one finish, a competing draft available for review and no second advance. An acknowledged edit leaves the queue. An unsent edit stays pending. A missing receipt, repeated ID, changed source file or broken revision chain must stop recovery.

These checks rely on a trusted journal and cursor. They do not establish archive ownership or protect a file on disk. Keep the private archive disconnected until both clients can restore and replay in isolation.

### Reconcile historical files

The [import rehearsal](v3/migration.ts) compares ordered rows across files and holds renumbered copies and ambiguous matches for review. Each decision refers to one file digest, workout and prior review count. It records inclusion and the complete exercise mapping for that version. Exclusions preserve source rows. A stored mismatch still requires review, and unmatched stored workouts stay separate. [Recovery](v3/recovery.ts) saves the source files and decisions and replays them after checking the digests. These helpers run on synthetic fixtures only. Run `pnpm --filter workset test v3/migration.test.ts backup.test.ts` to check the round trip.

### Review imported workouts on this device

The local rehearsal generates 248 synthetic workouts. It shows every exercise and set. The default scenario limits mapping to Lat Pulldown. A synthetic CSV column supplies setup evidence for 48 close neutral and four wide neutral sessions. Six have no recorded setup. These counts describe the fixture only. Decisions stay in this browser under the file digest. They do not change progression, enter the training journal or sync between devices.

Build the rehearsal using step 3 below. Run `WORKSET_REHEARSAL=1 pnpm --filter workset exec playwright test imports.e2e.ts --browser=all`. For an interactive replay add `--debug` in place of `--browser=all` and pause after History opens in the first test. Playwright supplies a synthetic endpoint and a fresh profile.

1. Choose **Review imported workouts** then **Review next**. Check Upper A on 16 January 2025. Expect five exercises and 16 sets. Open Bench Press to check four sets, then return to Lat Pulldown.
2. Select **Tower 2 · Close neutral · Parallel handle**. **This exercise only** saves one setup. Check the two-line equipment summary and choose **Undo** within ten seconds.
3. Select the same setup and choose **Review 48 matches**. Check the dates, clear and reselect all, then deselect 9 January. Apply to 47. Expect 11 left to review. **Undo** on the results screen restores 58.
4. Apply all 48. Review next and select **Tower 2 · Wide neutral**. Confirm the four individual matches. Six uncertain workouts remain. Each requires a separate choice. Reload and check that the remaining count persists.

#### Review several exercises in one workout

Run the rehearsal test above with `multi-imports.e2e.ts --debug`. Pause after History opens. This scenario uses `?imports=multi` and a separate synthetic file. The archive counts workouts. Each workout row counts exercises still awaiting a setup.

1. Choose **Review imported workouts** then **Review next**. Open **Bench Press** and select **Rack · Barbell · Total**. Review and apply 52 matches.
2. Choose **Review next**. Open **Cable Row** and select **Tower 2 · Close neutral · Parallel handle**. Review 48 matches. Ten uncertain rows need individual choices. Apply the batch and tap **Undo**. Reopen Upper A on 16 January. Bench Press keeps its rack. Cable Row and Lat Pulldown still need setups.
3. In a fresh profile, open **Lower A** on 14 January. Choose the rack for **Squat**. Apply 188 matches. The 58 Upper A workouts and two uncertain Lower A workouts still need review.

#### Two-workout duplicate fixture

Run the same debug command with `--grep 'History opens the first'` to use the separate `?imports=pair` fixture.

1. Pause after opening History.
2. Choose **Review imported workouts**. Expect two items. For #12, check **50 kg × 8**. Choose a setup. **Possible duplicate** stays visible until you resolve the match.
3. Choose **View original**. Check #01 against #12. **Exclude duplicate** advances to #13 with **50 kg × 7**. The left progress mark takes you back to #12. **View original** and **Keep both** reverse the exclusion.
4. Use the right progress mark for #13. Choose **Tower 2 · Wide neutral**. Check **Setup saved**, then **Undo**. Choose it again. Reload and return to History. Expect **All reviewed** if both included workouts have setups. Today still starts at Upper A.
5. Close the disposable profiles. Run `pnpm --filter workset build:v3` to restore the standard sample.

### Check workout validation

Use the [disposable database setup](#check-both-profiles-with-a-disposable-database). In step 3, add `--grep 'Auth rejects|Site rejects'` to the browser command. The synthetic Auth profile submits a partial workout marked complete. The Site profile changes the suggested weight to 100 kg. Each request should return 400. Submitting the original partial workout should produce the first receipt.

Both profiles also submit a workout with a 100 kg starting load and a recommendation recalculated to match. Expect 400 and then receipt 1 for the original workout. The [loopback servers](v3/rehearsal/validation.ts) read the accepted journal before a new write. They derive the prescription from the scheduled workout, saved setup and one-off adjustment. Resuming keeps the draft's prescription. Corrections use the history before the first outcome for that workout.

Run `pnpm --filter workset test v3/journal.test.ts` for warm-up choices, skips, duplicate sets, manual choices, stack availability and changes to a second exercise. To check reconnect, run the browser command with `--grep 'divergent skip'`. The offline finish should appear once in History for review, with Lower A next. Undo should restore the skip on both profiles.

The [database](v3/rehearsal/journal.sql) checks the journal cursor under lock before a new write. An intervening save returns 409 so the client can read the changes. An identical retry keeps its receipt. SQL also checks workout identity, revision order and the frozen plan on corrections.

### Check the write boundary

The disposable database requires a separate server token for writes in addition to the Site key or owner session. The [SQL checks](v3/rehearsal/check.sql) try a direct write with each client credential alone. Both must fail without advancing the journal. Reads still require a valid client credential. Only the loopback servers supply the extra token. They ignore any validator header sent by the browser.

Run `pnpm --filter workset test v3/journal.test.ts` for unknown fields, incompatible equipment, unavailable weights, stale adjustment sources and altered history. The server checks each change against accepted history. Changes to setups, adjustments, rules, blocks, closures and completed freestyle sessions append one entry. A pending block or active freestyle session can be cleared. An explicit workout deletion leaves the previous operation in the journal.

For a two-profile replay, follow the disposable setup below and add `--grep 'Site starts'` to the browser command. On the owner profile open **Plan → Base → Upper A → Lat Pulldown → Setup**. Increase 50 kg to 52.5 kg and choose **Use setup**. In **Today → Adjust once**, increase to 55 kg, choose **Resume 52.5 kg**, then **Save adjustment**. Wait for **Synced**. The Site should show **55 kg · Once** and open **Start workout** with 55 kg selected.

The rehearsal trusts the local servers and cannot prove that someone performed a recorded set. A production design still needs a reviewed server identity, credential rotation and limits on memory use. Keep the rehearsal isolated from private records.

### Check incremental validation reads

Run `pnpm --filter workset test v3/journal.test.ts`. The synthetic database fixture returns at most 50 events per page. With 51 saved events the first validation requests cursors 0 and 50. After another event arrives the next validation requests cursor 51 and receives one event. A correction still uses the history before the original workout.

Each loopback server retains its own confirmed events in memory for one journal. It checks access on every write, including retries, and asks the database to confirm existing receipts. It advances its cursor only after collecting all pages and checking for duplicate IDs, missing parent operations and a shrinking journal. A delayed response cannot replace a newer cursor. The database still checks the current cursor under lock.

Restarting the server requires a full read. The cache assumes an append-only journal for that server's lifetime. Discard the server when replacing a database or switching owners. The optimisation reduces network reads. The server still holds and processes the full history in memory.

### Measure validation on longer histories

From `apps/workset`, run `node --experimental-strip-types --expose-gc v3/rehearsal/benchmark.ts 500`. The [benchmark](v3/rehearsal/benchmark.ts) uses generated workouts, an in-memory journal and the rehearsal validator. It needs no services or credentials. Run `pnpm test v3/rehearsal/benchmark.test.ts` to check that each path forwards the same save once and reads the expected number of pages.

Each completed workout contributes a logged draft and a finish. The fixture cycles through the four base workouts with seven reps per prescribed set. It omits intermediate edits and retries. The measured operation starts the next workout. The cold validator starts empty. The primed validator has already seen everything except the last finish. Both receive the same new draft. The timer covers JSON handling and validation up to a simulated successful write. It excludes history generation, priming, forced garbage collection, browser, network and database work.

For each of seven rounds, run the command in a fresh process for each of 52, 252, 500 and 1000 workouts in that order. Each process warms up with four workouts, then measures cold followed by primed. The heap figure is the change in Node's heapUsed after garbage collection from before creating the validator to after the measured save. It includes priming and runtime allocations. It does not measure peak memory or the entire process.

Local results on macOS 26.6.2 arm64, Node 22.22.3, validator revision `90ae9885e8fd89058b48d7be7cb21766bb454ad9`. Values are medians with minimum–maximum ranges, rounded to two decimal places.

| Workouts |                Cold ms |              Primed ms |       Cold heap MiB |     Primed heap MiB |
| -------: | ---------------------: | ---------------------: | ------------------: | ------------------: |
|       52 |    22.21 (21.70–24.10) |    10.31 (10.15–11.24) |    1.36 (1.36–1.36) |    1.39 (1.39–1.39) |
|      252 |    89.14 (87.93–90.40) |    36.71 (35.76–39.14) |    6.53 (6.53–6.53) |    5.78 (5.75–5.78) |
|      500 | 166.42 (161.50–180.07) |    70.02 (69.04–76.05) | 12.85 (12.85–12.85) | 11.30 (11.30–11.33) |
|     1000 | 316.14 (307.10–324.93) | 133.89 (132.12–140.63) | 25.35 (25.35–25.36) | 22.64 (22.64–22.67) |

All 28 trials forwarded one save per path. Cold reads fetched 104, 504, 1000 and 2000 events respectively. Each primed read fetched one event. Even with that fixed read count, time and retained heap grew with history size. Profile the validator before attributing the cost to a particular function. Treat these measurements as a local baseline, not a phone latency estimate or a CI threshold.

### Profile a primed save

On 2 January 2027, seven fresh Node 22.22.3 processes ran the 1000-workout fixture at `cfcbfb662372b467f3fe8f78807300c4785a525b` on the same Mac. Each primed save read one event and forwarded one write.

To repeat the measurement, use Node’s inspector CPU profiler at a 100 µs sampling interval. Start immediately before the measured `save(body, events.length)` in the primed 2000-event run. Stop when it returns, before measuring heap. Exclude warm-up, the cold run, priming and the cursor probe. Count each sample once. Divide the samples in each call subtree by all samples in that run, including garbage collection.

| Work during the save                                                        | Median share |      Range |
| --------------------------------------------------------------------------- | -----------: | ---------: |
| Parsing the accepted journal directly under `validChanges`                  |        68.1% | 67.1–68.9% |
| Rebuilding training state in `getTraining`, including its own schema checks |        18.4% | 17.4–18.9% |
| Garbage collection                                                          |        11.5% | 10.8–11.8% |

Each run captured 896–923 samples. The table omits smaller call paths. These shares identify where to investigate. They cannot predict the speedup. The forwarder already validates each page and checks operation IDs across pages. Test whether it can reuse those validated events without parsing the entire journal again. Keep validation for untrusted inputs, record versions and historical corrections.

### Reuse validated journal pages

The rehearsal forwarder validates each page on arrival, then checks IDs and record versions across the combined history. It passes those events directly to training reconstruction. Corrections use the events before the original workout. The standalone `isValidSync` entry point still parses caller-supplied history in full.

On 2 January 2027 the local change on top of `bcf0e66b6db3c89e4324f602c76255fed8c3c7f5` used the [same benchmark and machine](#measure-validation-on-longer-histories). Each cell gives the median and range of seven fresh processes. All 28 trials forwarded one write per path. Each primed save fetched one event.

| Workouts |                Cold ms |           Primed ms |       Cold heap MiB |     Primed heap MiB |
| -------: | ---------------------: | ------------------: | ------------------: | ------------------: |
|       52 |    21.11 (20.12–21.59) |    4.15 (4.06–4.30) |    0.72 (0.72–0.72) |    0.86 (0.86–0.86) |
|      252 |    66.57 (65.52–68.90) |    9.48 (9.09–9.95) |    3.17 (3.17–3.17) |    3.20 (3.20–3.20) |
|      500 | 113.92 (112.52–114.95) | 17.40 (17.04–18.80) |    6.15 (6.14–6.15) |    6.23 (6.23–6.23) |
|     1000 | 211.17 (207.86–213.11) | 28.16 (25.90–30.37) | 11.96 (11.96–11.97) | 12.48 (12.48–12.52) |

At 1000 workouts the median primed save fell from 133.89 ms to 28.16 ms. The forwarder still retains every event and rebuilds training state on each new save. The heap figures include runtime allocations. They do not establish a memory bound.

### Check paged sync

The disposable database returns up to 50 operations per request and the latest journal position. The SQL check writes 51 synthetic operations in a transaction and verifies the boundary between pages before rolling back. Use the rehearsal SQL and client from the same revision.

After building the rehearsal, run `WORKSET_REHEARSAL=1 pnpm --filter workset exec playwright test finish-review.e2e.ts --browser=all --grep 'final page|repeated journal|shorter than'`. The browser fixtures use small pages to exercise the boundary without a database. A draft on the last page should open at **Log set 1**. A repeated page or a journal shorter than the saved history should leave the previous state intact with **Pending sync**.

The client collects the missing pages in memory before saving. The page limit bounds the operation count per response. It does not limit individual payload sizes or total device storage. Sync and rollback both check each record's previous revision.

### Check access after a rejected sync

Follow [steps 1–3 below](#check-both-profiles-with-a-disposable-database) to prepare the disposable database and rehearsal build. Run `WORKSET_REHEARSAL=1 pnpm --filter workset exec playwright test sync.e2e.ts --browser=all --grep 'open tab|renewed|expired Auth|rejected Site'`. The fixture substitutes invalid credentials and simulates an outage. It never changes a real account.

- A fresh browser profile requires a successful first read. During an initial outage expect **Access denied**. Restore connectivity and reload before logging. Run the browser check with `--grep 'fresh profile stays locked'`.
- After a 401 or 403, expect **Access denied** in both tabs of the same origin. A reload offline or during an outage must keep the workout hidden.
- Restore the synthetic owner session. The first request reads the journal before sending any queued draft. Check that the Site can resume the draft and the owner can reopen it offline.
- Restore the Site key while offline and reconnect. Expect **Synced** and **Log set 1** without another reload.

The browser stores the access lock alongside the training journal in IndexedDB and notifies open tabs through BroadcastChannel. Blocking localStorage prevents opening imports but leaves training history available to the authorised owner. The lock only controls what the rehearsal displays. It cannot detect revocation while disconnected, encrypt cached records or establish who owns the device. Production still needs an offline access policy and a trusted identity for each client.

### Check both profiles with a disposable database

The [rehearsal SQL](v3/rehearsal/journal.sql) disables legacy writes in an empty disposable database. Keep it outside the deployment migrations. Never apply it to an existing archive. The [browser fixture](v3/sync.e2e.ts) binds two loopback servers on temporary ports. One sends a synthetic Auth token. The other supplies a test Site identity and a separate key. Each scenario has a fresh journal and separate browser storage.

1. With approval, use a fresh local Supabase project on loopback port 54321. Apply the two original Workset migrations, then run the rehearsal SQL and [checks](v3/rehearsal/check.sql) with psql and `ON_ERROR_STOP=1`. The checks roll back their fixtures.
2. Sign up a fictional local owner. Provision the empty singleton with that local user ID and the SHA-256 hex digest of the UTF-8 string `synthetic-site`. Set `REHEARSAL_KEY` to the local publishable key and `REHEARSAL_TOKEN` to the synthetic owner's session token in the test process only. Never use a hosted credential.
3. From the workspace root run `pnpm --filter workset exec vite build --mode workset-rehearsal --base /workset/ --outDir ../prototype/dist/workset --emptyOutDir`. Capture the result of `select token from workset_private.validator` from the disposable database with local administrative psql into `REHEARSAL_VALIDATOR` in the test process only. Keep it out of logs, browser storage and Vite variables. Run `pnpm --filter workset exec playwright test sync.e2e.ts --browser=all`. Repeat with `SITE_FIRST=1` and `--grep divergent` to reverse the reconnect order. These tests skip without the local owner token.
4. For interactive review use Playwright headed mode with a breakpoint after both profiles connect. On the first profile log a set with warm-ups enabled. On the second pause, change defaults to Off and 90 seconds, then resume. The timer still uses 120 seconds. Finish offline with **Finish** and **Save & finish**. Reload, reconnect and refresh the first profile. Check for one partial Upper A in History and a 90-second timer on Lower A.
5. Close both profiles, discard only the disposable services and clear all three temporary variables. Run `pnpm --filter workset build:v3` to restore the local-only build. The protected preview cannot run these two-device checks.

The device saves the draft transition and per-occurrence revision in one IndexedDB transaction. Each operation names its previous operation for each changed record. The database locks the singleton before checking receipts and expected versions. The ordered journal retains tombstones and previous revisions. The client checks response shapes and rebuilds the sample before accepting changes. This tests recovery mechanics. Production still needs reviewed parent-version constraints, a bounded change feed, independent validation of training evidence and a trusted Site identity boundary. The rehearsal scenario header only separates fixtures.
