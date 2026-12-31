# Workset data guide

Before changing how Workset saves history, check the [current save contract](#current-save-contract). Before building the new logger, use the [agreed training behaviour](#agreed-training-behaviour) with the [mobile design and prototype](https://github.com/usmaanalii/personal-tools/pull/274#issuecomment-8235837338).

The first two sections describe the existing database. The redesign, proposed records and migration below still need implementation. The [schema handoff](https://github.com/usmaanalii/personal-tools/pull/274#issuecomment-8235945929) includes a relationship diagram, example JSON and acceptance cases. All examples here are fictional.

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

Use structured selectors for exercise, grip, attachment and physical equipment in Plan and Freestyle. Display the active variation and machine in Progress. The prototype can create a fresh history key when someone edits text. A rename, reorder or note edit must preserve identity. Require a starting load for a new combination. Keep unknown grip, machine or load basis unresolved until confirmed.

### Today, History and Progress

- **Start or resume.** Open the active draft first. Starting a planned workout freezes its targets and creates zero results. Show all sets for the current exercise. Only logging confirms a set. Support undo, correction, per-set changes and drops linked to their parent. A machine change affects subsequent sets only.
- **Rest.** Offer planned rest, a custom timer or Off before and during training. Save a session choice separately from the default. Preserve the timer deadline across navigation. Associate measured rest with the following set. Leave unmeasured time blank, including when using an independent watch.
- **Finish.** Keep the next workout distinct from the next appearance of the lift. After Upper A, Lower A is next while Upper A Bench returns next round. Changing the upcoming Squat target leaves Bench unchanged.
- **History.** Group planned workouts by block and round with actual dates. Show recorded sets, unit, equipment, drops, rest and notes. Preserve the rule, target and explanation that applied when training began.
- **Progress.** Browse by exercise. Compare the selected role, variation and compatible setup across rounds or explicitly linked blocks. Keep Upper and Push separate. Show rep changes at equal loads and rep context when weights differ. For mixed loads or unequal set counts, show individual sets without claiming a gain. Link heaviest-set and total-rep trends to the underlying sessions.

### Suggestions and one-off adjustments

Support fixed loads, increases after each eligible session and double progression. Cable Row can stay fixed at 45 kg. With three working sets of 6–8 at 85 kg and a 2.5 kg step, Bench Press holds at 85 after 8/8/7. Correcting the last set to 8 earns 87.5 kg. Show the qualifying sets and rule version under **Why this load?**

**Ask at every adjustment how the following appearance should progress.** If the lifter changes 87.5 kg to 85 kg once, show the prior value and require a choice before saving. The prototype's automatic return to the usual load is superseded.

| Answer recorded on this adjustment                                | After 85 kg × 8/8/7 | After 85 kg × 8/8/8 |
| ----------------------------------------------------------------- | ------------------- | ------------------- |
| Resume the earned target (`resume_unadjusted`)                    | 87.5 kg             | 87.5 kg             |
| Recalculate from the adjusted workout (`recalculate_from_actual`) | 85 kg               | 87.5 kg             |

Keep the original suggestion, selected target, following policy and actual results separate. Cancel preserves the existing choice. At Start prefer a valid adjustment, then a valid suggestion, then the configured starting target. Recheck changed evidence before applying an old choice. Permanent changes belong in Plan.

### Freestyle between blocks

Every freestyle session opens empty. Enter each exercise, variation, machine and result manually. Never suggest trials, prefill alternatives or swap exercises automatically. Keep any number of trials in History, outside planned rounds, progression and trends. Let the lifter keep, tweak, replace, add or defer a choice for the next draft. Only an explicit action starts the next block.

## Proposed records for implementation

Use stable IDs scoped to the authorised archive. Keep independently referenced records relational. Ordered groups, frozen targets and set results can use validated, versioned JSONB. Validate nested IDs against the exact revision when writing.

| Record                                           | Relationships and constraints                                                                                                                                                                                                                                                |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Macrocycle, block, split workout                 | Parent IDs, order, status, target rounds, dates and revision. Retain earlier split order for recorded rounds.                                                                                                                                                                |
| Cycle role, slot, rule version                   | Link each slot to a workout and role. Store method, optional block scope, effective round, increment, unit and eligibility policy. Resolve the latest applicable version within scope. Never infer continuity from display text or position.                                 |
| Exercise, variation, station, setup version      | Link a variation to its exercise and a setup to an allowed exercise/station pair. Keep archived hardware identifiable. Match comparable load conventions, equipment, execution and units within the intended role.                                                           |
| Rep target, scheme version, prescription version | Each group references a target and specifies count, role and rest. A slot's active prescription selects variation, setup, execution, scheme and starting loads. Make a new version for a private edit.                                                                       |
| Occurrence, item                                 | One planned occurrence per block, round and split workout. One item per occurrence and slot. Keep stable target IDs, resolved prescription and rule. Retain identity when postponing or skipping.                                                                            |
| Workout, workout revision                        | Bind a planned occurrence at most once. Allow imports and freestyle without that link. Store timestamps, local date, zone, purpose, start snapshot and ordered confirmed results. Append corrections or explicit deletion markers.                                           |
| Result                                           | Stable ID, optional target, set kind, actual setup, decimal load, unit and basis, full and partial reps by side, measured rest, notes and nested drops. Preserve kg and lb, total, per-hand, per-side, assistance and stack readings. Distinguish zero, missing and skipped. |
| Suggestion                                       | Target item and revision, source workout revision and qualifying set IDs, rule version, raw and rounded loads, reason and algorithm version. Deduplicate by item and input key. Preserve superseded explanations.                                                            |
| Adjustment                                       | Item and choice revision, optional suggestion for that item, prior and selected values, unit, scope, following policy and cancellation state. Reject stale edits.                                                                                                            |

Derive round progress, next workouts, exercise comparisons and trends from accepted records. Retain suggestions shown or used. A correction invalidates affected open suggestions and flags stale adjustments for review. Keep past starts intact.

## Decisions still open

Confirm these policies before implementing the affected behaviour.

- **Carry-over and trial adoption.** Start with editable planned settings. Offer earned loads only for explicitly continued, compatible roles. After **Use in plan**, show trial results for reference and ask for the starting load and rule. The prototype copies the last trial weight and can inherit the replaced rule.
- **Partial saves and skips.** The prototype advances once on explicit Save & finish and evaluates each completed exercise independently. Confirm whether to keep this, how to count skipped workouts and when an incomplete session holds every lift.
- **Eligibility.** Confirm minimum reps for linear increases, mixed loads, extra sets, warm-ups, drops, deloads, unequal sides and unavailable weight increments. The proposed double-progression rule counts required working sets only.
- **Other variation changes.** Decide when support, stance, angle, side, assistance, leverage, range, focus, pause or tempo warrants a separate progression. Confirm starting loads after scheme changes. Do not infer the meaning of ambiguous labels such as “single”.
- **Draft recovery.** Decide whether unfinished drafts remain device-local or can resume across devices. Preserve the draft when a save fails.

## Migration and recovery safeguards

1. **Prove recovery first.** Inventory both clients, existing backups, offline devices and pending edits. Restore a private snapshot in isolation. Include the singleton, protected seed, imported and local rows, profiles, corrections, plans, drafts and merge bases. Check both existing [backup formats](backup.ts).
2. **Reconcile the import.** Preserve original bytes, file digest, source identity, logical row references, labels, dates, units, missing fields and repeated sets. Return the existing receipt for the same file. Across exports compare source workout IDs and ordered contents. Review ambiguous matches. Keep mappings and manual corrections versioned. Account for every row, including workouts without sets. Never invent historical confirmations or rules.
3. **Add per-workout saves alongside the old path.** Commit the workout, occurrence binding, provisional preview and queued operation together on the device. Clear the draft only on success. Distinguish pending, synced and conflicted changes. Keep choices tied to the calculation shown.
4. **Handle retries and races.** Authorise the archive and check the operation ID, payload and expected record revisions in one server transaction. Return the prior receipt for identical retries. Reject changed payloads under the same ID. Prevent double completion and duplicate increases. Keep both drafts on a conflict. Replay pending changes over refreshed state.
5. **Rehearse the switch.** Repeat the backfill with zero duplicates. Compare IDs, order, dates, units, sets, links and corrections. Test two devices, lost acknowledgements, stale adjustments, explicit deletion and a partial history read. Check both access paths and denial for unrelated accounts.
6. **Switch both clients safely.** Block legacy saves and direct mutations before enabling partial reads. Reconcile the final changes and keep outdated clients read-only. A branch push updates the preview alone. After new writes, preserve and replay the journal during recovery so rollback retains acknowledged changes.

Use synthetic fixtures for the [design checks](https://github.com/usmaanalii/personal-tools/pull/274#issuecomment-8235837338). Follow the [shared database guide](../../docs/database/README.md#regenerate-the-reference) when changing schema objects or access rules.
