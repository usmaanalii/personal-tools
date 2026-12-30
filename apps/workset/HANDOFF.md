# Workset handoff · 30 December 2026

[Open the Vercel branch preview](https://personal-tools-preview-git-codex-workset-e84ac6-usyyys-projects.vercel.app/workset/) · [Draft PR #274](https://github.com/usmaanalii/personal-tools/pull/274) · [Design archive](design-history/mobile-logging/README.md) · [Setup guide](README.md)

## Resume on the PR branch

Use `/workspace/personal-tools` in Cloud or clone `usmaanalii/personal-tools`. Fetch origin and check out `codex/workset-workout-log`. Check the latest PR checks, branch head and Vercel deployment before working. Push completed checkpoints to that branch. Leave main unchanged.

The user logs almost every workout on a phone. Keep **Log workout** first. Flat, incline, dumbbell and incline dumbbell bench are distinct exercises. Choose the movement before its rep range. Keep machine and gym identity with each lift. Rest targets, actual rest and fatigue notes belong to the set after the break. The [design notes](DESIGN.md) cover the Gym Hero reference.

Open [the gallery](design-history/mobile-logging/index.html) locally or browse [the captures](design-history/mobile-logging/README.md) on GitHub. There are 15 phone screens, a desktop overview, two early concept boards and a separate interactive walkthrough. The Storybook record is available with `STORYBOOK_DESIGN_HISTORY_PREVIEW=1 corepack pnpm --filter @scratch-pages/ui storybook`. It stays out of the published catalogue.

## Hosting and data

- The `personal-tools-preview` Vercel project deploys from Git. Commit `4bef2d38` added the separate Workset build at `/workset/`. The Prototype root still uses its QA project. Workset uses two public, branch-specific settings to reach the Personal Tools database. See [Vercel preview setup](README.md#vercel-preview).
- Sign in with the verified Personal Tools Supabase account matching the owner's Vercel email. The preview needs no ChatGPT session. Opening the page requires a connection. After opening it, saves are local first. **Import & backup** shows sync status, retry, conflict resolution and sign-out. Drafts stay on the device. Commit `cc3cf6a8` separates drafts by owner and handles expired sessions.
- Both [database migrations](../../docs/database/README.md#workset) are applied. The original CSV is stored compressed behind row-level security and matched the upload byte for byte. Keep the export, owner ID, credentials and personal standalone HTML out of Git. Preserve the singleton and 900 historical workout rows. The import contains 17,573 sets, 915 original exercise labels and 382 identified movements.
- The [owner-only Site](https://workset-training-log.steelyhoneysuckle.chatgpt.site) remains a separate deployment, last verified at version 2, source revision `e791791`. It uses a Worker credential to reach the same archive. A branch push updates Vercel only. Keep the Site access policy and secrets in place.
- Commit `a25f66a9` incorporated main through `54783205` and regenerated the database references. The Google QA consent and Quran test fixture changes were also present on main at that point. Use the PR diff for the remaining scope.

## Verification

- Workset passed 37 Vitest tests, strict TypeScript and both build modes. All 661 tracked frontend TypeScript sources were covered by the five compiler configurations. Vite still warns about the main chunk at roughly 529 kB before compression.
- Local Chromium at 390 and 1024 pixels used separate sessions with real local Supabase Auth, PostgREST and PostgreSQL. The phone saved Bench Press with an 8–10 range, 65 and 62.5 kg sets, a 40 kg drop, 120 seconds planned, 150 actual and a fatigue note. The second browser synced and exported those fields with the original fixture CSV. Signing out there left the first session active. An unrelated account was denied.
- All 36 Workset pgTAP checks passed, including Site and owner interoperability. A hosted owner-role transaction saved and re-read a test workout and rolled back. The follow-up query found zero test rows, revision 2 and all 900 imported workouts. The deployed branch returned HTTP 200 at `/workset/`.
- The remaining real-world check is to log a genuine session on the owner's phone, wait for **Up to date** and refresh **History** on a second signed-in device. Compare the exercise, machine, rep range, loads, drop and actual rest. The local test used synthetic credentials. No personal login was attempted.

Run the [development checks](README.md#development) before pushing. See the [database guide](../../docs/database/README.md#workset) for schema regeneration and [PR checks](https://github.com/usmaanalii/personal-tools/pull/274/checks) for the current GitHub results.
