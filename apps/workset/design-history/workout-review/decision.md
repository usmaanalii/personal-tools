# What changed since my last workout?

The previous review repeated equipment and load details under each set. In Progress the workout picker and separate lists of orange links competed with the actual results. The owner chose a review sheet over the logger, small equipment drawings and a comparison by set. Of the three marker palettes, the owner chose B. Teal and charcoal distinguish directions without grading the workout.

The first three layouts explored a short list, a table and a chart. The second round combined D’s sheet, smaller versions of E’s equipment illustrations and F’s comparison. The owner chose the middle palette in the last colour study.

{{evidence: hybrid-1, marker-palettes}}

{{evidence: staggered, progress}}

The first set was lighter. The third stayed at 50 kg and gained one rep. The sheet opens this exercise automatically. **Edit** returns to the logger. **Save & finish** commits the workout. Expand **Workout totals** to open the source session.

{{evidence: weight}}

Here the lifter raised the weight on all three sets and did two fewer reps overall. **Next workout** explains the prescription. **Compare another round** appears when there is a choice of earlier compatible rounds.

## Replay the comparison

The ImageGen boards use synthetic values based on the original review and Progress screens. Their timestamps come from the local concept files. The opening letters refer to layout options. The later palette letters refer only to colour. No owner screenshots or personal workout data are included.

Run `pnpm --filter workset build:v3` then `pnpm --filter workset exec playwright test workout-review.e2e.ts --browser=all` from the repository root. Use the synthetic sample. Chromium on macOS compares all three screens at 390 × 844. All three engines exercise keyboard return and enlarged text. Inspect differences before changing a reference.

The owner approved the ImageGen concepts in the Workset conversation. The browser captures show local changes based on the revision in the record. They retain the sample and offline indicators. The sample starts at round 5 with a previous round 4, so the figures differ from the illustrated rounds 6 and 7. The design review used Impeccable’s critique, distill and colorize guidance.
