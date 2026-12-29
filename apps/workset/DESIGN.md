# Workset design

## Decisions

The initial concepts explored starting with a workout, a training ledger and a movement library. The owner prioritised logging at the gym and a phone-first layout. Workset opens the logger on phones. A shortcut starts today’s planned workout or repeats the latest workout. Prefill offers other scheduled sessions, templates and recent history. Collapse an exercise to see the rest of the workout, or keep it open for quick set entry.

[Gym Hero’s public site](https://gymhero.me/) and the iPhone screenshots on it informed the visual direction. The site uses Nunito, orange-red #E93E0E and white on a light grey ground. Workset uses the same header colour on phones, with a darker #C4350A for buttons and small text. The narrow set rows keep the previous reps and load near the next entry. Larger tap targets, a fixed bottom navigation bar and grouped drop rows support one-handed use.

The phone header links to the overview, gym equipment and data tools. The bottom bar includes Log, Plans, History, Exercises and Notes. The larger view opens the training overview with a persistent sidebar. Frequency counts include all recorded workouts. Recent load charts separate units and equipment to avoid implying a conversion between cable stacks.

## Review

Try a repeated workout, adjust one load, add a drop, and change machines before the next set. The first exercise should retain the original machine and sets. Changing an untouched prefilled machine should clear its planned values. Check that an equipment trial or deload is visible after saving and that History can correct a past setup without modifying the CSV.

The conceptual boards and screenshots with personal training data stay outside the repository. This is a local prototype pending owner review.
