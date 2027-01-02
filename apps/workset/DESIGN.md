# Workset design

## Mobile v3

**Quiet, modern, purposeful.** Between sets the lifter should see what to do next, the numbers needed to do it and how to correct a mistake. On History the first question is often “Which workout was that?” Give dates and identifying details more room than the controls.

### Visual language

Use the system font and tabular numbers on a white surface. Let spacing group related information. Keep dates and values easy to scan, use muted text for context, and reserve burnt orange for actions, selection and the current position. Use a hairline where a group changes. A row rarely needs both a divider and a box. Use the [Workset theme](v3/style.css) for colour.

| Situation                | Default                                                                                                                                       | What to avoid                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Log a set                | Keep weight, reps and one primary action together. Reveal notes and unusual inputs on request.                                                | A permanent form for rest, load basis, partial reps and every other exception.                                  |
| Explain a setup          | Put machine and grip on the first line and the attachment below. Align **Change** to the right.                                               | An orange outline around a long, right-aligned value. Keep a clear focus ring for keyboard users.               |
| Choose several workouts  | Make the entire row a label. Put a hollow circle or a filled circle with a tick at the right. Keep a native checkbox and its accessible name. | A leading square checkbox, colour alone or a tiny isolated tap target. Allow system controls in forced colours. |
| Browse a large selection | Use compact month headings with a selected count and a trailing chevron. Retain counts when collapsed.                                        | A triangle at the left of every heading or a separate card for each date.                                       |
| Confirm a save           | Keep the result in context. Pair a short status with **Undo** when reversible.                                                                | A banner that displaces the next action or a second confirmation dialog.                                        |
| Nothing selected         | Disable **Apply setup**. When selected, show how many exercises will change.                                                                  | “Apply to 0 exercises”.                                                                                         |

Use [SelectionRow, DisclosureRow, SaveConfirmation and PrimaryAction](v3/review-controls.tsx) for these patterns. See the [approved comparisons](design-history/import-review/decision.md) for the actual spacing and states. The import review groups more than five matches. Other lists should group only when that helps someone find an item.

### Interaction and movement

Make rows comfortable to tap with one thumb. Keep interactive targets at least 44 CSS pixels high and give standalone icons a 44 × 44 target. Keep visible focus and meaningful names, hide decorative arrows from assistive technology and announce save results without taking focus. After a tap, preserve the scroll position unless the task moves to a new view or focus needs revealing. A timer tick must never pull the page back. Check that the keyboard, Safari controls and bottom navigation leave the active field and action reachable.

### Reference screens

Compare the [rejected checklist](design-history/import-review/screens/previous.png) with the [grouped list](design-history/import-review/screens/grouped.png). Look at the alignment of the dates, how the month count reads and where the eye lands first. Check the [short list](design-history/import-review/screens/short.png) alongside the [empty selection](design-history/import-review/screens/empty.png). For confirmation, compare [one save](design-history/import-review/screens/setup.png) and [a batch](design-history/import-review/screens/saved.png).

### Reviewing and comparing workouts

Use the [review sheet and Progress examples](design-history/workout-review/decision.md) when changing these screens. **Finish** opens a sheet over the current workout. Keep **Edit** and **Save & finish** explicit. A small equipment drawing helps identify each exercise. Show one summary for a uniform exercise. Open staggered, skipped, mixed-setup and partly logged exercises so the lifter can check each set. Keep repeated setup details out of ordinary set rows.

Lead Progress with what changed. Keep the previous and current results aligned by set. Use a slim up arrow in deep teal (`increase`, #006964) and a down arrow in warm charcoal (`muted`, #605D59). Keep numbers in ink. For unchanged totals use a muted dash and words. Name the direction, quantity and unit for assistive technology. Reserve burnt orange for interaction and selection. A lighter workout may be intentional.

Compare like setups only. At a common weight, show the rep difference with that weight. When the uniform load changes, show weight and rep differences separately with both original results. For staggered loads show changes alongside the corresponding sets. Never count a skipped or missing set as zero. Keep the next prescription and its reasoning together under **Next workout**.

### Logging and training

Follow the [approved mobile v3 walkthrough](https://github.com/usmaanalii/personal-tools/pull/274#issuecomment-8250495419) for the synthetic branch. Today, Plan, History and Progress share a white surface, system type, tabular numbers and burnt orange actions. Keep working sets visible around one editor. Show the calculation on request. The [handoff](HANDOFF.md) records the current scope.

Use the same setup editor in Plan and the logger. Plan saves the recurring setup. During a workout, **Continue** opens the scope choices for a change. The approved setup and switch screens keep machine and attachment choices behind rows, with width and palm direction visible together. A fixed handle explains its grip. Label every row in a mixed exercise so the active machine cannot be mistaken for the machine used earlier. Return focus to **Switch** on cancellation and to the log action after applying a change.

Today shows the next unresolved position. Settings changes future workouts. Resume later keeps the current workout and timer intact. Keep one logging action beside the active inputs, show confirmed results in their planned positions and open the detailed editor from a logged row. History groups sessions by round. Progress shows a rep change only for matched sets at the same weight. Load changes retain rep context and mixed results use individual rows.

## Original logger decisions

These notes preserve the earlier design. For v3, use the system type and white header above.

The initial concepts explored starting with a workout, a training ledger and a movement library. The owner prioritised logging at the gym and a phone-first layout. Workset opens the logger on every screen. Prefill offers scheduled sessions, templates and recent history. Collapse an exercise to see the rest of the workout, or keep it open for quick set entry.

[Gym Hero’s public site](https://gymhero.me/) and the iPhone screenshots on it informed the visual direction. The site uses Nunito, orange-red #E93E0E and white on a light grey ground. Workset uses the same header colour on phones, with a darker #C4350A for buttons and small text. The narrow set rows keep the previous reps and load near the next entry. Larger tap targets, a fixed bottom navigation bar and grouped drop rows support one-handed use.

The phone header links to the overview, gym equipment and data tools. The bottom bar includes Log, Plans, History, Exercises and Notes. A persistent sidebar opens the training overview on larger screens. Frequency counts include all recorded workouts. Recent load charts separate units and equipment to avoid implying a conversion between cable stacks.

## Review

Try a repeated workout, adjust one load, add a drop, and change machines before the next set. The first exercise should retain the original machine and sets. Changing an untouched prefilled machine should clear its planned values. Check that an equipment trial or deload is visible after saving and that History can correct a past setup without modifying the CSV.

[Open the design archive](design-history/mobile-logging/README.md) for the original boards and current phone screens. The hosted version uses an owner-only Site with server-side Supabase access.
