# Finding a saved reading

A learner who has just completed a page wants to check the result without losing the next passage. The current Today view advances to the next assignment. With two scheduled readings and one catch-up reading completed, the header reports three of six read.

{{evidence: baseline}}

## Proposed change

A1.4 confirms the page and mistake count next to Edit. Keep Completed today collapsed while work remains. Count only assignments scheduled today in the header.

{{evidence: saved}}

A1.5 shows all three reads. Page 294 was due yesterday. Label it with its due date so the learner can see why the list has three entries and the scheduled count is two of five. Show an approximate time as recorded and leave an unknown time out. Open the exact result from its row and restore the queue position on return.

{{evidence: completed}}

This builds on the original A1.1–A1.3 proposal. A collapsed list alone left the last save implicit. Opening every result displaced the next task. The new confirmation keeps both in view. Open the list automatically when no outstanding reading remains. Implementation and publication await separate approval.

## Review scope

The independent visual review and detector checks covered the planner in [PR #310](https://github.com/usmaanalii/personal-tools/pull/310). The critique and audit score the existing interface only. Inspect the full-page replacement, draft recovery and overdue-date findings before release.

The three captures use the same synthetic schedule in the local Chromium build. Playwright captured the baseline and two temporary DOM variants at 390 × 877 CSS pixels with a 2× device scale. The disclosure opened by touch. The proposed Edit and reading links illustrate placement only. No app code changed.

The [Impeccable playbooks](https://github.com/pbakaus/impeccable/blob/2160106898cabc7f9ba307d0dc02f1facd055cd2/plugin/skills/impeccable/SKILL.md) informed the critique, audit and simplification. Engine 0.1.56 ran the source detector, browser overlay and report storage. [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/336a501bafa5d34c3d91f39b45d35636d410252b/.claude/skills/ui-ux-pro-max/SKILL.md) informed the focus check. [Accessibility](https://github.com/addyosmani/web-quality-skills/blob/c6b06ad1285cd6b129b58455b2eec96ab6b67fa7/skills/accessibility/SKILL.md) informed keyboard, accessibility tree and axe checks.
