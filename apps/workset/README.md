# Workset

Workset is a mobile-first gym log in Personal Tools. The phone opens the workout logger. Tablets and desktops open the overview. The prototype works in the browser without an account.

## Try a workout

1. Open **Import & backup** using the database icon. Choose a Gym Hero CSV. Skip this step with a preloaded private copy.
2. Tap **Repeat last workout** or **Prefill**. If a session is scheduled for today, it takes the shortcut position. Tap an exercise header to expand or collapse it. To start from scratch, enter an exercise variation or choose a recent one.
3. Use **Copy sets** when a variation has previous sets and the current fields are empty. **Repeat set** copies one row and its drops. **Add set** creates a blank row. **Add drop** links a second load to the current set. You can enter reps without a weight and change units per set.
4. Set the gym and purpose. Open **Workout details** to enter the workout name, date and notes. Each exercise has its own note field too. To clear an unfinished session, open **Workout details → Discard draft**.
5. Tap **Save as template** below the exercise list to reuse a routine, or **Save workout** to log it. A scheduled session is marked complete when you save its workout.

## Use two different cable stacks

1. Tap **Add gym** or the dumbbell in the phone header. Add a gym and two machines, for example Window cable and Rack cable. Give each a ratio or tension note, a setup description, a photo if useful and a link to the relevant exercise variation.
2. Under **Exercises**, create a variation in an existing family or make a new family. Add a grip description and photo. Existing labels keep their original names. Equipment linked to the selected variation appears first in the machine picker at that gym.
3. Pick the machine in the log. Switching an untouched prefilled exercise clears its planned values. Once you have entered sets, selecting another machine opens a new entry and preserves the first machine’s sets. Workset never calculates a conversion between stacks.
4. Use **History → Edit setup** to assign the gym, purpose and individual machines to an older workout. These assignments are saved separately from the CSV. When a variation has no machine selected, a prior entry from the same gym takes priority, with unassigned history as a labelled fallback. Choosing a machine restricts recall to that machine.

## Plan a training block

**Plans → From history** turns a workout into a reusable template. You can adjust each set and its drops in the template editor. **Schedule a block** sets the start date, number of weeks, training days and template for each day. Select deload weeks to tag all of their scheduled sessions. The tag leaves the loads for you to adjust. **Schedule a session** supports individual workouts, deloads, 1RM tests, equipment trials and one-offs. **Edit** changes an individual upcoming session. Opening a session prefills its planned date and the template’s gym. Change the date under Workout details if training on another day.

## Data model

| Record               | What it keeps                                                                                                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Imported workout     | Original CSV rows, exact strings, dates, recorded units, blank values and multiline notes. A new set numbered 1 starts another exercise entry.                                                |
| Family and variation | A suggested browsing group plus the exact exercise label, optional family correction, description and photo. Parentheses can supply setup tags or a rep target. Personal markers stay intact. |
| Gym and machine      | An equipment ID tied to one gym, with type, tension, setup text, photo and supported variations.                                                                                              |
| Workout              | Date, purpose, gym, note, exercise entries and an optional planned session ID. Each exercise points to a variation and an optional machine.                                                   |
| Set and drops        | Individual reps, load and unit. Each drop is a child of its parent set. The overview counts parent sets.                                                                                      |
| Template and block   | Reusable exercises and loads, calendar slots, deload weeks and completed workout links.                                                                                                       |

The importer recognises explicit deload and 1RM workout titles. It leaves ambiguous gym and equipment references for the owner to resolve. An imported setup correction requires a matching source ID, timestamp, workout name and ordered variation names. Changing a family only affects browsing. See [the design decisions](DESIGN.md).

## Storage and privacy

Workset stores records in IndexedDB and keeps the current draft in local storage. New entries stay in the browser profile and origin where you log them. The downloaded HTML file itself does not change. Browser storage may be cleared or restricted, especially for local files. For regular phone use, serve the blank build from a stable private HTTPS address and import the archive once.

Finish a draft before using **Import & backup → Export backup**. The JSON contains the original CSV, saved workouts, setup corrections, families, profiles, photos, gyms, machines and plans. Restoring replaces the destination data and clears its open draft. Replacing only the CSV keeps Workset records. Keep preloaded HTML and JSON private. There is no cross-device sync.

## Build in Personal Tools

Use the repository’s Node version and pnpm version. Run from the repository root.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter workset dev
corepack pnpm --filter workset test
corepack pnpm --filter workset build
```

Vite prints the development address. The production build is in `apps/workset/dist`. It contains no personal archive. To build a portable HTML copy, select a private destination outside the repository.

```sh
corepack pnpm --filter workset standalone --csv /absolute/export.csv --out /absolute/private-workset.html
```

Omit `--csv` for an empty copy. The build embeds the code, styles and Nunito font. The SIL Open Font License is included in Import & backup.

## Implementation path

1. [data.js](data.js) parses Gym Hero rows, builds the variation index and applies reversible setup corrections. [training.js](training.js) creates independent workout drafts and saves completion alongside each workout.
2. [log.js](log.js) handles set entry and previous performance. [equipment.js](equipment.js) and [variations.js](variations.js) handle reusable descriptions and photos. [plans.js](plans.js) generates calendar slots. [views.js](views.js) and [dashboard.js](dashboard.js) provide search and charts.
3. [storage.js](storage.js) saves browser state. [backup.js](backup.js) validates imports and migrates earlier backups. The tests use synthetic records.
4. A later phone release could add an installable offline web app and optional sync. For sync, use authenticated per-owner tables, row-level security, private photo storage and a local write queue. Test offline edits and duplicate retries before relying on it across devices.
