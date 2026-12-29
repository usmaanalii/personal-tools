# Workset handoff · 29 December 2026, 11:38 UTC

Check the branch, PR and deployment again before acting. This snapshot may be stale.

Start in: /workspace/personal-tools

In Cloud, run `cd /workspace/personal-tools && codex`. On another host, clone [usmaanalii/personal-tools](https://github.com/usmaanalii/personal-tools), fetch origin and switch to `codex/workset-workout-log`. Check [draft PR #274](https://github.com/usmaanalii/personal-tools/pull/274) against main. The React checkpoint is `71c70d0a`. The user wants frequent pushes to this branch. Keep main unchanged unless they ask to merge.

## Current continuation

**Visual starting point.** Open the [design archive](design-history/mobile-logging/README.md) for both concept boards, the original interactive walkthrough and screenshots of the React logger.

The owner logs almost exclusively on a phone. Keep Log workout first. Choose the movement, then its rep range. Flat, incline, dumbbell and incline dumbbell bench are distinct. Keep gym and machine identity with each lift. A longer rest can change the next set’s reps. Record actual rest before that set against the planned seconds, including any fatigue note. Copy targets into plans and repeats. Keep actual rest with its original performance.

- Read [the app guide](README.md), [design notes](DESIGN.md) and [database notes](../../docs/database/README.md#workset). Use Node 24, the pinned pnpm and the repository hooks.
- The Supabase migration in `supabase/migrations/20261229075206_workset_training_sync.sql` is already applied to Personal Tools. The historical import has 900 workouts, 17,573 sets, 915 source labels and 382 identified movements. Preserve it. The original CSV and generated personal HTML stay outside Git.
- The installed Site has a separate source repository. Its URL is [Workset](https://workset-training-log.steelyhoneysuckle.chatgpt.site). The owner-only access policy is part of the security model. Three production environment variables are provisioned. Do not print keys, switch access modes or insert a second settings row.
- Site version 2 deployed successfully at 11:36 UTC with the React logger, rest tracking and Supabase bindings. The separate Site source revision is `e791791`. Later Personal Tools commits do not automatically update that deployment.

## Evidence and pending checks

Local PostgreSQL passed 23 pgTAP checks. A rolled-back remote save returned the expected rep target. A request without the Site credential could see zero workouts. The TypeScript domain and Worker migration passed 31 Vitest tests, with MSW for network calls. A local Chromium journey verified the bench picker, 120 seconds planned versus 150 actual, a fatigue note, a drop, history and reload. Those checks do not establish live Site authentication or cross-device sync.

After the next build, repeat typecheck, Vitest and production build. Review the hosted sync status and save a distinctive test workout from a signed-in phone, then open History from a second signed-in browser. Use an isolated test account or the owner’s chosen real workout. Reopen a session offline and check that drafts survive refresh when the app is available. Never claim live sync based solely on a simulated server.

## Suggested skills

Use React, TypeScript strictness, frontend testing and React testing with the personal notes under `/workspace/skills/notes`. Use Supabase and Sites for deployment work. Keep the PR continuation updated with evidence and any limitations. Report decisions needed first, or say none, then give the latest pushed checkpoint.
