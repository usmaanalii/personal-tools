# Workset handoff · 29 December 2026, 18:09 UTC

Check the branch, PR and deployment again before acting. This snapshot may be stale.

Start in: /workspace/personal-tools

In Cloud, run `cd /workspace/personal-tools && codex`. On another host, clone [usmaanalii/personal-tools](https://github.com/usmaanalii/personal-tools), fetch origin and switch to `codex/workset-workout-log`. Check [draft PR #274](https://github.com/usmaanalii/personal-tools/pull/274) against main. The React checkpoint is `71c70d0a`. The design evidence checkpoint is `84fa2dd6`. A separate Google consent change, `0c712ea6`, arrived on this same branch while Cloud was paused. It touches the Prototype app. Review it separately before merging. The user wants frequent pushes to this branch. Keep main unchanged unless they ask to merge.

## Current continuation

**Visual starting point.** Open the [design archive](design-history/mobile-logging/README.md) for both concept boards, the original interactive walkthrough and screenshots of the React logger. The checked-in capture set includes 14 phone screens, one desktop overview and two concept boards. A clean clone of the branch loaded all 17 captures. Open [the interactive gallery](design-history/mobile-logging/index.html) locally to browse and enlarge the images. The seven sections and image dialogs were tested at 390 and 1366 pixels. The four original walkthrough tabs opened at 390 and 1366 pixels. Run `STORYBOOK_DESIGN_HISTORY_PREVIEW=1 corepack pnpm --filter @scratch-pages/ui storybook` locally to see the Workset record. The public catalogue excludes it.

The owner logs almost exclusively on a phone. Keep Log workout first. Choose the movement, then its rep range. Flat, incline, dumbbell and incline dumbbell bench are distinct. Keep gym and machine identity with each lift. A longer rest can change the next set’s reps. Record actual rest before that set against the planned seconds, including any fatigue note. Copy targets into plans and repeats. Keep actual rest with its original performance.

- Read [the app guide](README.md), [design notes](DESIGN.md) and [database notes](../../docs/database/README.md#workset). Use Node 24, the pinned pnpm and the repository hooks.
- The Supabase migration in `supabase/migrations/20261229075206_workset_training_sync.sql` is already applied to Personal Tools. The historical import has 900 workouts, 17,573 sets, 915 source labels and 382 identified movements. Preserve it. The original CSV and generated personal HTML stay outside Git.
- The installed Site has a separate source repository. Its URL is [Workset](https://workset-training-log.steelyhoneysuckle.chatgpt.site). The owner-only access policy is part of the security model. Three production environment variables are provisioned. Do not print keys, switch access modes or insert a second settings row.
- Site version 2 deployed successfully at 11:36 UTC with the React logger, rest tracking and Supabase bindings. The separate Site source revision is `e791791`. Later Personal Tools commits do not automatically update that deployment. The additional dialog guard and component tests from `5b553e24` are on the branch. They were added after Site version 2.

## Evidence and pending checks

- Workset passed all 33 Vitest tests, strict TypeScript, and the production Vite build. Vite reported a 527 kB JavaScript chunk before gzip. Compiler coverage across the five frontend configurations included all 609 tracked TypeScript and TSX sources. The design record suite passed 20 tests. The local Storybook generator includes Workset only in its preview output.
- Local Chromium on production assets verified the bench picker, a 120-second target with 150 seconds of rest, a fatigue note, a drop, history and reload. Plans, machine changes and backup restore passed separate browser checks. The two-browser merge and conflict test used a simulated API.
- Local PostgreSQL passed 23 pgTAP checks. A remote transaction saved and read a rep target before rolling back. The anonymous role could see zero workouts without the Site credential.
- Live Worker logs showed two successful GET/PUT pairs at `/api/workset`. Supabase reported revision 2, 900 imported workouts and zero new workout rows at the check. This confirms the server path for saved changes. No real workout was added for testing.

**Next live check.** With the owner’s next logged workout, compare the saved session on a second signed-in device. Check its movement, range, machine, drops and recorded rest. Keep drafts local. A fully offline page refresh requires a cached or downloaded build.

## Suggested skills

Use React, TypeScript strictness, frontend testing and React testing with the personal notes under `/workspace/skills/notes`. Use Supabase and Sites for deployment work. Keep the PR continuation updated with evidence and any limitations. Report decisions needed first, or say none, then give the latest pushed checkpoint.
