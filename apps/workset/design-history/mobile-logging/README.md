# Workset design archive

Start here when resuming [PR #274](https://github.com/usmaanalii/personal-tools/pull/274). The phone captures below show the React prototype. The earlier concepts preserve the alternatives and the owner's design reference.

Open [the interactive gallery](index.html) from a local checkout, or browse the images below directly on GitHub. Select a screen to enlarge it. For local Storybook, run `STORYBOOK_DESIGN_HISTORY_PREVIEW=1 corepack pnpm --filter @scratch-pages/ui storybook` from the repository root and open **Design History → Fitness → Workset**. Keep this record local to the preview catalogue.

The Vercel preview offers [Google and email sign-in](screens/sign-in.png). The [confirmation screen](screens/email-confirmation.png) explains where to open the link and how to change the address. Returning owners go straight to the workout log.

## Log a workout

| Start with the exercise                                        | Choose the movement                                                      | Choose the range and enter a set                                              |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| ![Recent movements and the main search](screens/new-start.png) | ![Separate flat, incline and dumbbell movements](screens/new-search.png) | ![Bench Press with a 6–8 target and 120 seconds of rest](screens/new-set.png) |

## Capture an extended rest

| Start a rest and add 30 seconds                               | Record what actually happened                                                       |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| ![Running timer with an extended goal](screens/new-timer.png) | ![Actual rest of 150 seconds, 30 seconds longer than planned](screens/new-rest.png) |

### Saved workout

[View the saved workout, drop and fatigue note](screens/new-history.png).

## Plan and reuse a session

| Pick a starting point           | Plans                                 | Deload week                           |
| ------------------------------- | ------------------------------------- | ------------------------------------- |
| ![Prefill](screens/prefill.png) | ![Scheduled plans](screens/plans.png) | ![Four-week block](screens/block.png) |

| Default rest                                  | Individual set                             | Gym and machines                    | Station details                                  |
| --------------------------------------------- | ------------------------------------------ | ----------------------------------- | ------------------------------------------------ |
| ![Exercise target](screens/template-rest.png) | ![Set override](screens/rest-override.png) | ![Equipment](screens/equipment.png) | ![Machine details](screens/equipment-detail.png) |

[Compare the alternate cable station](screens/equipment-alternate.png). The movement remains the same while the pulley ratio changes.

## Review on a larger screen

![Desktop training overview](screens/overview.png)

## Earlier concepts and first build

[Open the first mobile walkthrough](concepts/Workset-mobile.png) or open the [original interactive design gallery](concepts/Workset-designs.html) locally with the adjacent walkthrough folder. The gallery predates the movement and rest controls. Its workout, cable, planning and archive screens provide design context.

### First round

![Three alternative starting points for the personal gym log](concepts/design-directions.png)

### Mobile refinement

![Original mobile workout logging concepts](concepts/mobile-logging-mockups.png)

The [handoff](../../HANDOFF.md) links to setup, verification and release state. The [design rationale](../../DESIGN.md) explains the familiar orange and grey palette.
