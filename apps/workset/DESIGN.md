# Workset design

## Mobile v3

Follow the [approved mobile v3 walkthrough](https://github.com/usmaanalii/personal-tools/pull/274#issuecomment-8250495419) for the synthetic branch. Today, Plan, History and Progress share a white surface, system type, tabular numbers and burnt orange actions. Keep working sets visible around one editor. Show the calculation on request. The [handoff](HANDOFF.md) records the current scope.

Use the same setup editor in Plan and the logger. Plan saves the recurring setup. During a workout, **Continue** opens the scope choices for a change. The approved setup and switch screens keep machine and attachment choices behind rows, with width and palm direction visible together. A fixed handle explains its grip. Label every row in a mixed exercise so the active machine cannot be mistaken for the machine used earlier. Return focus to **Switch** on cancellation and to the log action after applying a change.

Today shows the next unresolved position. Settings changes future workouts. Resume later keeps the current workout and timer intact. Keep one logging action beside the active inputs, show confirmed results in their planned positions and open the detailed editor from a logged row. History groups sessions by round. Progress shows a rep change only for matched sets at the same weight. Load changes retain rep context and mixed results use individual rows.

## Original logger decisions

The initial concepts explored starting with a workout, a training ledger and a movement library. The owner prioritised logging at the gym and a phone-first layout. Workset opens the logger on every screen. Prefill offers scheduled sessions, templates and recent history. Collapse an exercise to see the rest of the workout, or keep it open for quick set entry.

[Gym Hero’s public site](https://gymhero.me/) and the iPhone screenshots on it informed the visual direction. The site uses Nunito, orange-red #E93E0E and white on a light grey ground. Workset uses the same header colour on phones, with a darker #C4350A for buttons and small text. The narrow set rows keep the previous reps and load near the next entry. Larger tap targets, a fixed bottom navigation bar and grouped drop rows support one-handed use.

The phone header links to the overview, gym equipment and data tools. The bottom bar includes Log, Plans, History, Exercises and Notes. A persistent sidebar opens the training overview on larger screens. Frequency counts include all recorded workouts. Recent load charts separate units and equipment to avoid implying a conversion between cable stacks.

## Review

Try a repeated workout, adjust one load, add a drop, and change machines before the next set. The first exercise should retain the original machine and sets. Changing an untouched prefilled machine should clear its planned values. Check that an equipment trial or deload is visible after saving and that History can correct a past setup without modifying the CSV.

[Open the design archive](design-history/mobile-logging/README.md) for the original boards and current phone screens. The hosted version uses an owner-only Site with server-side Supabase access.
