# Next.js + Vercel + Supabase

The connection page uses the [shared light style guide](../../docs/style-guide/README.md), including its design tokens and Button component. Shared styles enter through `src/app/globals.css`, which registers production sources and excludes tests. Tailwind utilities in the root layout set the document baseline and page components own their presentation. The page and layout are Server Components; `ConnectionCheck` handles browser interactions, and the server route holds the Supabase configuration. After changing shared UI, run `pnpm --filter next-vercel-supabase-app check` and `test:e2e`. Dark mode is planned for later.

**Live app:** https://next-vercel-supabase-app.vercel.app

This App Router app runs independently of Prototype. Select Check connection on the home page to call the public Supabase Quran reader through the Next.js server at `GET /api/supabase`. The page shows progress, lists the chapter names, meanings and verse counts on success, displays a safe error if the request fails, and lets you retry. The last successful catalogue survives reload in the same tab when browser session storage is available. Select **Check again** to fetch fresh data.

After a successful check, the circular arrows replace the initial button label. The control keeps the accessible name **Check again**. Sign out keeps its visible label. See [shared icon guidance](../../packages/ui/README.md#icons-and-actions) and the [Lucide and Feather notices](public/lucide-LICENSE.txt).

## Run locally

Use the repository's Node version (`.nvmrc`) and pnpm 9.5.0. Install from the repository root:

```sh
pnpm install --frozen-lockfile
cp apps/next-vercel-supabase-app/.env.example apps/next-vercel-supabase-app/.env.local
pnpm --filter next-vercel-supabase-app dev
```

Fill in `.env.local`, then open http://localhost:3000 to check the connection. You can view and build the page without backend settings, but the API returns a safe 503 response until those settings are valid.

Use `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the existing Supabase project. These are server-only variables in this app. Do not use `NEXT_PUBLIC_`, secret keys, or service-role keys. Local environment files are ignored by Git. No new database tables or schema changes are needed.

The server calls `/functions/v1/quran-reader/v3/chapters` with the configured publishable key and validates the JSON with Zod. The reader accepts a GET without an Origin header on this operation. The browser calls only the same-origin Next route. The route returns 503 for missing configuration and a safe 502 for upstream failures, timeouts or invalid JSON. Requests bypass the cache.

## Google sign-in

Set `AUTH_ORIGIN` to the exact origin visitors use, such as `http://localhost:3000` for local development. In the existing Supabase project, enable Google and add that origin's `/auth/callback` to the redirect allowlist. Google must continue to redirect to the Supabase project's OAuth callback. Keep the existing Prototype allowlist entries.

When auth is configured, the shared toolbar links to **Sign in** at `/sign-in` for guests and **Profile** at `/profile` for signed-in users. Profile shows the verified identity and includes sign-out. Guests who open Profile can sign in and return there. The public connection check remains available to guests.

Next.js exchanges the PKCE code and keeps the access and refresh tokens in host-only, HttpOnly cookies. Hosted cookies require HTTPS. The callback, refresh proxy and sign-out route share the session cookie policy in `src/app/auth/session-cookies.ts`. The Supabase adapter owns the separate, short-lived PKCE verifier cookie. The server refreshes the access token when its cookie expires and verifies the current identity with Supabase before rendering. The refresh cookie lasts at most 30 days from its last rotation, subject to Supabase's session limits. The browser sees the shared app session and calls same-origin Next.js routes for sign-in and sign-out.

### Email sign-in links

Editing the email address clears the previous confirmation. Select **Send sign-in link** to request a link for the new address.

Email sign-in uses the same exact `/auth/callback` allowlist entry. The browser sends the request to the same-origin `/auth/email-link` route. Open the email link in the requesting browser within 10 minutes, while its proof cookie is available. A later sign-in request can replace that proof.

Use the shared Supabase project's Email provider, `ConfirmationURL` template and SMTP setup. On the authorised Vercel deployment, open Profile as a guest and request a link. Confirm the return to Profile, reload, then sign out. Repeat the expired-link, replay and identity checks for this app. Do not record the browser during the real account checks. [Shared email configuration and hosted checks](../prototype/README.md#email-sign-in-links)

## Quality checks

Run from the repository root:

```sh
pnpm --filter next-vercel-supabase-app check
pnpm --filter next-vercel-supabase-app test:e2e
```

`check` runs Biome lint and formatting checks, Next route type generation, strict TypeScript and Vitest integration tests with coverage. Lint warnings fail the check. The lint rules include the shared recommended rules, Next.js/React checks, explicit-any and `@ts-ignore` errors, and floating-promise checks. Coverage must reach 100% of statements, branches, functions and lines in the app's `src/app/api/` and `src/lib/` code. The chapter catalogue route tests exercise the shared response schema through HTTP responses. The schema source lives in `packages/api-contracts`, outside this coverage gate.

The UI tests render the connection lab and account controls in jsdom. MSW supplies HTTP responses for the chapter catalogue check and the server auth tests. The account controls also run with fake Google, email and sign-out actions.

The app's `biome.json` extends the repository settings. Biome replaces ESLint, but its type inference and rules differ from typescript-eslint. The floating-promise rule is enabled as an error and is still an experimental nursery rule. Strict TypeScript runs as a separate check.

`test:e2e` builds Next.js for production and starts it on port 3100. It also starts a local Supabase fixture on port 54329. Desktop and mobile Chromium tests check the public chapter catalogue, Google and email callbacks, session restoration and sign-out. The email test reads its link from the fixture mailbox.

The test files are:

- `src/components/connection-check.test.tsx` for page interactions.
- `src/app/api/supabase/route.test.ts` for the HTTP handler.
- `src/app/auth/google.test.ts` for callback, session, and cookie behaviour at the provider boundary.
- `src/app/auth/email-link.test.ts` for the email request, provider throttling and callback proof.
- `tests/connection/chapters.e2e.ts` for the browser journey used locally and on deployments.
- `tests/connection/authentication.e2e.ts` for the local production auth journey.
- `tests/connection/fixtures/` for the local upstream server.

Local browser tests save screenshots and traces when they fail. The journey itself takes no unconditional screenshots. Hosted checks disable recordings to avoid saving authentication data.

Useful individual commands:

```sh
pnpm --filter next-vercel-supabase-app lint
pnpm --filter next-vercel-supabase-app format:check
pnpm --filter next-vercel-supabase-app typecheck
pnpm --filter next-vercel-supabase-app test
pnpm --filter next-vercel-supabase-app build
pnpm --filter next-vercel-supabase-app start
```

For the first browser run on a fresh machine, install Chromium:

```sh
pnpm --filter next-vercel-supabase-app exec playwright install chromium
```

Playwright starts and stops the local app and fake backend. It refuses to reuse a server already running on those test ports. Avoid running a production build and development server against the same `.next` directory simultaneously.

## Deploy to Vercel

Use the existing project `prj_JMebKnoQdyM6tIXkOSCbVNsMOSyc` in team `team_MZ10t1hz7YShThLCkaopqpe6` (`usyyys-projects`). Keep its Root Directory set to `apps/next-vercel-supabase-app`, use Node 22.x, and allow access to workspace files outside that folder. Configure production `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` on the server. This app does not need another Vercel project.

For production Google sign-in, set the server-only `AUTH_ORIGIN=https://next-vercel-supabase-app.vercel.app` and allowlist `https://next-vercel-supabase-app.vercel.app/auth/callback` in Supabase. To verify Google on a protected preview, configure that deployment with its own approved HTTPS origin and allowlist its exact callback. Use a stable preview alias if the deployment origin is not available when signing in. The generated pre-promotion URL uses the public chapter catalogue smoke unless it has been configured as an exact auth origin.

If the public connection check works and **Sign in with Google** is missing, check that `AUTH_ORIGIN` is set for Vercel Production. After changing it, run **Vercel apps / Verify and release** on `main` to deploy with the new value. Once the button appears, check that it opens Google and returns to the app through `/auth/callback`.

On each configured hosted origin, use a real account to check the Google redirect, callback, reload and sign-out. Open the home URL directly and confirm the session is consistent. Confirm an expired or revoked session can return to guest mode, and leave any checks you could not reproduce open on the issue. Record the deployment ID and commit without saving tokens or browser login state.

Complete the one-time setup in [the shared release runbook](../../.github/workflows/VERCEL_RELEASES.md) before enabling automatic releases. It explains the GitHub environment and credentials, adding another app, and recovering from a failed release. This app's settings are in `scripts/releases/projects.json`. GitHub Actions handles deployment, so Vercel Git deployments stay disabled in both project settings and `vercel.json`.

After setup, an approved relevant push to `main` does the following:

1. Runs quality checks and the desktop/mobile tests against the local fake backend.
2. Builds with production settings and uploads to a new Vercel URL while the public website stays on the previous version.
3. Tests that new URL against the real Supabase service.
4. Points the public domain at the tested build, checks its deployment ID, and tests the public website too.

The release job can run only after quality checks pass. Vercel's build command is therefore `pnpm build`, without another quality run. CLI builds and uploads start at the workspace root so shared packages are available. Production output and downloaded environment files stay on the temporary runner; GitHub does not cache or save them as artifacts.

For an already accessible deployment:

```sh
PLAYWRIGHT_BASE_URL=https://next-vercel-supabase-app.vercel.app pnpm --filter next-vercel-supabase-app test:smoke
```

This command opens the deployed app in desktop and mobile browsers and checks the chapter catalogue through the real Next route and Supabase service. It loads the catalogue, checks that it survives reload, then fetches it again with **Check again**. It starts no local server or fake backend.

Protected deployment URLs need extra setup. Before providing the automation-bypass secret, the release runner checks Vercel's metadata for the expected team, project, production environment, commit SHA and URL. It then supplies `VERCEL_VERIFIED_ORIGIN` and exchanges the secret for a secure cookie limited to that host. That setup request cannot follow redirects, and later requests use the cookie. Hosted checks save no traces, screenshots, videos or browser login state. Local browser tests keep their usual failure recordings.

## CI and merge protection

`.github/workflows/next-app.yml` chooses which projects need checks and calls `vercel-app.yml` for each one. PR jobs have no production credentials. Main pushes compare against this project's last successful GitHub environment deployment, so changes from failed or superseded releases still get picked up after a later unrelated push. If CI cannot work out what changed, it runs all the project's checks and release steps. A manual run on `main` also runs them all and finds the deployment URL automatically.

Require **Next.js quality and E2E** and **Biome lint** in branch protection. The first check keeps a result visible even when a PR does not affect this app: it passes an intentional skip and fails a selection or app-job error. The workflow also requires app quality to pass before release. Coverage keeps `NODE_ENV=test` so the tests use React's test build.

GitHub keeps local test reports and coverage for seven days. It keeps release identifiers and step/status records for thirty days. Raw production build output, environment files, authentication state and hosted browser reports are excluded.

To confirm a release, check that its workflow completed successfully and its release artifact records `status: verified` for the intended commit. That result includes live checks before and after promotion and confirmation of the public domain's deployment ID. Release evidence and acceptance reviews are recorded on [#32](https://github.com/usmaanalii/personal-tools/issues/32).

## Shared API contract

The route validates Reader v3 with `ChapterCatalogueSchema` and returns `{ chapters }` to the connection check. It uses the shared JSON error response helper. Install dependencies from the repository root and include workspace files outside the app Root Directory in Vercel builds. [API contracts](../../packages/api-contracts/README.md)

## Shared default guide

The app imports the owned Button and consumes the shared `--theme-*` mappings directly. Its page composition and technical monospace labels remain app-local. The temporary colour aliases are removed in #28 without changing rendered values or behaviour. The [adoption inventory](../../docs/style-guide/adoption.md) records state coverage and verification limits.

Shared UI/token edits continue to select this app's quality and production-browser checks. Pages owns the catalogue build; the Next release no longer repeats it. The app remains independently buildable with its existing commands and server-only configuration. The alternate catalogue theme does not add a production theme switcher.

### Account deletion

In **Profile**, signed-in users can choose **Delete account** and request a
verification email. Open the link in the browser that requested it. Verification
keeps the app session and opens the final confirmation. Cancelling invalidates
the request. Confirmed deletion clears both app session cookies and returns the
user to the connection lab with guest navigation. An unresolved result appears as pending.

An invalid or expired link needs a fresh request. If verification is unavailable or you’ve made too many attempts, wait before requesting a new link from Profile. Only a verified response sets a proof cookie.

Enable the feature on the Next.js server with `ACCOUNT_DELETION_ENABLED=true`.
Set the Edge Function's `ACCOUNT_DELETION_NEXT_CALLBACK` to
`<AUTH_ORIGIN>/auth/account-deletion/callback`. Configure the exact path and
deletion-intent query pattern in Supabase Auth alongside the ordinary sign-in
callback. [Backend redirect configuration](../../supabase/functions/README.md#account-deletion) The Next.js server forwards the
verified session bearer and publishable key to the operations under
`/functions/v1/account-deletion/v1/intents`. The Edge Function keeps the
service-role key. Use an isolated hosted project and the disposable-account
checks in [#113](https://github.com/usmaanalii/personal-tools/issues/113) before
production enablement. To remove the Next.js deletion controls and disable its
deletion routes, unset `ACCOUNT_DELETION_ENABLED` and redeploy.
