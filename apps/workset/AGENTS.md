# Workset UI work

## Before changing a screen

1. Read [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md#mobile-v3). Run Impeccable `context` from `apps/workset`. Its map may only point to the design file. Read the actual section.
2. Open the nearest [approved screen and its rejected alternative](design-history/import-review/decision.md). Inspect the current screen with synthetic data. Name the lifter’s next action and what competes with it.
3. Follow the [project design workflow](../../docs/design/SKILLS.md#impeccable-workflow). Show the affected states in context and get approval before changing their appearance. Reuse [logging controls](v3/controls.tsx) and [review controls](v3/review-controls.tsx) where they fit. Keep this guidance specific to Workset.

## Before handing over

For changes to the logger, review sheet, Progress or shared navigation, replay the [workout review comparisons](design-history/workout-review/decision.md). Check the two directions independently. A heavier set can have fewer reps.

- Compare the rendered change with the chosen reference. Include the longest label and the empty, selected, saved, error and high-volume states that apply. Check touch, keyboard focus, enlarged text and scrolling with the bottom navigation visible. Follow [the viewport and accessibility checks](../../docs/design/review.md#check-the-interaction).
- Run the applicable behaviour tests. When changing History, shared controls or styles, run the [visual comparisons](design-history/import-review/decision.md#replay-the-comparison). Report any skipped checks, including device and spoken feedback. Inspect the diff before accepting a visual change. Keep the previous reference and add a new approved version when the design changes.
- Use synthetic fixtures only. Keep design evidence local unless the owner separately approves publication. Never use the live archive as a design fixture.
