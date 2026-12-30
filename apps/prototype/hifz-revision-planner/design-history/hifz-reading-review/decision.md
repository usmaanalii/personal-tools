# Finding a saved reading

A learner who has just completed a page wants to check the result without losing the next passage. The original Today view advanced to the next assignment. With two scheduled readings and one catch-up reading completed, the original header reported three of six read.

{{evidence: baseline}}

## Proposed change

A1.4 confirms the page and mistake count next to Edit. Keep Completed today collapsed while work remains. Count only assignments scheduled today in the header.

{{evidence: saved}}

A1.5 shows all three reads. Page 294 was due yesterday. Label it with its due date so the learner can see why the list has three entries and the scheduled count is two of five. Show an approximate time as recorded and leave an unknown time out. Open the exact result from its row and restore the queue position on return.

{{evidence: completed}}

This builds on the original A1.1–A1.3 proposal. A collapsed list alone left the last save implicit. Opening every result displaced the next task. The new confirmation keeps both in view. Open the list automatically when no outstanding reading remains. Publication requires separate approval.

## Original review scope

The independent visual review and detector checks covered the planner in [PR #310](https://github.com/usmaanalii/personal-tools/pull/310). The critique and audit score the existing interface only. Inspect the full-page replacement, draft recovery and overdue-date findings before release.

The three captures use the same synthetic schedule in the local Chromium build. Playwright captured the baseline and two temporary DOM variants at 390 × 877 CSS pixels with a 2× device scale. The disclosure opened by touch. The proposed Edit and reading links illustrate placement only. These mockups preceded implementation.

The [Impeccable playbooks](https://github.com/pbakaus/impeccable/blob/2160106898cabc7f9ba307d0dc02f1facd055cd2/plugin/skills/impeccable/SKILL.md) informed the critique, audit and simplification. Engine 0.1.56 ran the source detector, browser overlay and report storage. [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/336a501bafa5d34c3d91f39b45d35636d410252b/.claude/skills/ui-ux-pro-max/SKILL.md) informed the focus check. [Accessibility](https://github.com/addyosmani/web-quality-skills/blob/c6b06ad1285cd6b129b58455b2eec96ab6b67fa7/skills/accessibility/SKILL.md) informed keyboard, accessibility tree and axe checks.

## Local implementation and checks

The owner approved implementation in the working conversation. The original review record remains local. The implementation captures and follow-up reports use the working tree based on 117ca0ab. The revision field identifies that base until the changes have a commit of their own.

{{evidence: saved, local-saved}}

{{evidence: completed, local-completed}}

The last save stays above the next passage. Completed today shows all three readings while Scheduled shows two of five. The built version uses a 390 × 844 Chromium viewport at 1× scale and the original synthetic schedule. The expanded capture includes the rest of the scrollable page. Playwright exercised the signed-in app with intercepted test responses. The sample Storybook calendar does not reproduce these account flows.

The review used Impeccable 4.13.21 and engine 0.1.56. The independent critique scored 31/40 against the original 26/40 before final refinements. The follow-up audit scored 17/20 against 14/20. The two placeholder styles measured 6.88 to 1 against paper. The mobile and desktop checks covered replacing a full-page image, cancelling, switching entry modes, recovering a failed save and returning to a completed reading. Clearing the time kept the original date visible. The tests used synthetic account data. A physical iPhone and a screen reader were unavailable.
