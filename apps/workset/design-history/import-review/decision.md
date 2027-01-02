# How do I know which workouts will change?

The lifter wants to reuse a Lat Pulldown setup without losing track of exceptions. The approved direction keeps the date at the left and the selection at the right. The earlier capture has every row selected. The new one deliberately leaves out 9 January.

{{evidence: previous, grouped}}

## What changed

The first revision moved the checkmarks but left a rule under every row. The owner chose lighter headings, fewer dividers and an inline confirmation.

{{evidence: first, batch}}

Collapsed months still show their counts. Applying 47 leaves 11 to review, including the omitted workout. **Undo** reverses that batch. For a single setup, the attachment gets its own line under the machine and grip. The previous boxed value wrapped awkwardly and made the whole field look active. A keyboard focus ring still belongs on the focused control.

{{evidence: saved, setup}}

For four matches the dates include the year. The short-list concept said “Apply to 0 exercises”. The owner approved **Apply setup** instead. Compare all four selected with none selected.

{{evidence: short, short-list, empty}}

## Evidence and scope

The owner approved the four states and revised empty label in the Workset design conversation on 1 January 2027. The ImageGen boards used the previous Workset screenshot and synthetic selection counts. The earlier screenshot, single save and boards came from work in progress on top of c077dae. The four final browser captures show the implementation committed in f40f1ec. Capture times use the source files’ UTC modification times. These are local rehearsal captures, not physical phone or Storybook interaction tests.

## Replay the comparison

Use Node 24, the workspace dependencies and Playwright browsers. From the repository root, run the following commands in order with port 48176 free. This replaces the generated sample temporarily. The test supplies synthetic data in a fresh profile. No database or account is needed.

```sh
pnpm --filter workset exec vite build --mode workset-rehearsal --base /workset/ --outDir ../prototype/dist/workset --emptyOutDir
WORKSET_REHEARSAL=1 pnpm --filter workset exec playwright test imports.e2e.ts --browser=all
```

The screenshot test compares the four reference PNGs in macOS Chromium at 390 × 844. Other engines run the interaction checks. The manual path is in **apps/workset/DATA.md → Review imported workouts on this device**. Inspect any expected, actual and difference images under the Workset test results. A changed system font can affect comparison. Do not refresh the baseline just to clear a failure.

After testing, restore the ordinary sample with `pnpm --filter workset build:v3`.
