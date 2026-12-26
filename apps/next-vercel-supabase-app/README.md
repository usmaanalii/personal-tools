# Next.js connection lab

Open [the lab](https://next-vercel-supabase-app.vercel.app) and select **Check connection** to test Supabase through the Next.js server. Guests can run the check. Success lists chapters, meanings and verse counts. The last successful catalogue survives reload in the same tab when session storage is available. Select **Check again** (circular arrows) to refresh it.

## Run locally

Use [the workspace setup](../../README.md#run-locally) with the Node version in [`.nvmrc`](../../.nvmrc). From the repository root, copy the example into a new local file.

```sh
cp -n apps/next-vercel-supabase-app/.env.example apps/next-vercel-supabase-app/.env.local
```

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `.env.local`. Keep them server-only. Never use `NEXT_PUBLIC_`, secret keys or service-role keys. Run `pnpm dev:next` and open [localhost:3000](http://localhost:3000).

The browser calls [`GET /api/supabase`](src/app/api/supabase/route.ts). The server requests `/functions/v1/quran-reader/v3/chapters` without an Origin header, validates the [shared schema](../../packages/api-contracts/README.md) and returns `{ chapters }`. Requests bypass the cache. A 503 means missing configuration. Check upstream availability, timeout and response format for a 502.

## Google sign-in

Set `AUTH_ORIGIN` to the exact origin visitors use, such as `http://localhost:3000` for local development. In the existing Supabase project, enable Google and add that origin's `/auth/callback` to the redirect allowlist. Google must continue to redirect to the Supabase project's OAuth callback. Keep the existing Prototype allowlist entries.

When auth is configured, the shared toolbar links to **Sign in** at `/sign-in` for guests and **Profile** at `/profile` for signed-in users. Profile shows the verified identity and includes sign-out. Guests who open Profile can sign in and return there. The public connection check remains available to guests.

Next.js exchanges the PKCE code and keeps the access and refresh tokens in host-only, HttpOnly cookies. Hosted cookies require HTTPS. The callback, refresh proxy and sign-out route share the session cookie policy in `src/app/auth/session-cookies.ts`. The Supabase adapter owns the separate, short-lived PKCE verifier cookie. The server refreshes the access token when its cookie expires and verifies the current identity with Supabase before rendering. The refresh cookie lasts at most 30 days from its last rotation, subject to Supabase's session limits. The browser sees the shared app session and calls same-origin Next.js routes for sign-in and sign-out.

### Email sign-in links

Editing the email address clears the previous confirmation. Select **Send sign-in link** to request a link for the new address.

Email sign-in uses the same exact `/auth/callback` allowlist entry. The browser sends the request to the same-origin `/auth/email-link` route. Open the email link in the requesting browser within 10 minutes, while its proof cookie is available. A later sign-in request can replace that proof.

Use the shared Supabase project's Email provider, `ConfirmationURL` template and SMTP setup. On the authorised Vercel deployment, open Profile as a guest and request a link. Confirm the return to Profile, reload, then sign out. Repeat the expired-link, replay and identity checks for this app. Do not record the browser during the real account checks. [Shared email configuration and hosted checks](../../docs/prototype/accounts.md#email-sign-in-links)

## Account deletion

In **Profile**, signed-in users can choose **Delete account** and request a
verification email. Open the link in the browser that requested it. Verification
keeps the app session and opens the final confirmation. Cancelling invalidates
the request. Confirmed deletion clears both app session cookies and returns the
user to the connection lab with guest navigation. An unresolved result appears as pending.

An invalid or expired link needs a fresh request. If verification is unavailable or you’ve made too many attempts, wait before requesting a new link from Profile. Only a verified response sets a proof cookie.

Enable the feature on the Next.js server with `ACCOUNT_DELETION_ENABLED=true`.
Set the Edge Function's `ACCOUNT_DELETION_NEXT_CALLBACK` to
`<AUTH_ORIGIN>/auth/account-deletion/callback`. Add the [deletion callback and query pattern](../../docs/operations/account-deletion.md#configure-callbacks) alongside the ordinary sign-in callback in Supabase Auth.

The Next.js server forwards the
verified session bearer and publishable key to the operations under
`/functions/v1/account-deletion/v1/intents`. The Edge Function keeps the
service-role key. Use an isolated hosted project and the disposable-account
checks in [#113](https://github.com/usmaanalii/personal-tools/issues/113) before
production enablement. To remove the Next.js deletion controls and disable its
deletion routes, unset `ACCOUNT_DELETION_ENABLED` and redeploy.

## Quality checks

Run from the root. Install Chromium before the first browser test.

```sh
pnpm --filter next-vercel-supabase-app exec playwright install chromium
pnpm --filter next-vercel-supabase-app check
pnpm --filter next-vercel-supabase-app test:e2e
```

- [`check`](package.json) runs Biome lint and formatting, route type generation, strict TypeScript and Vitest with coverage. Warnings fail lint. [Coverage](vitest.config.ts) requires 100% of statements, branches, functions and lines in `src/app/api/` and `src/lib/`. MSW supplies HTTP responses for catalogue and server auth tests.
- [Playwright](playwright.config.ts) runs a production build on port 3100 and a Supabase fixture on 54329. Keep both free and stop development servers using the same `.next` directory. Desktop and mobile tests cover the catalogue, Google and email callbacks, session restoration and sign-out. Local failures retain traces and screenshots.

For presentation changes, check the [shared guide](../../docs/style-guide/README.md), [icon labels](../../packages/ui/README.md#icons-and-actions) and [Lucide and Feather notices](public/lucide-LICENSE.txt).

## Deploy to Vercel

Use the existing [project and runtime](../../scripts/releases/projects.json). Set the Root Directory to `apps/next-vercel-supabase-app`, allow access to workspace files and set both server variables in Production. Follow the [release runbook](../../.github/workflows/VERCEL_RELEASES.md) for credentials, branch protection, verification and recovery. Keep Vercel Git deployments disabled.

For production Google sign-in, set the server-only `AUTH_ORIGIN=https://next-vercel-supabase-app.vercel.app` and allowlist `https://next-vercel-supabase-app.vercel.app/auth/callback` in Supabase. To verify Google on a protected preview, configure that deployment with its own approved HTTPS origin and allowlist its exact callback. Use a stable preview alias if the deployment origin is not available when signing in. The generated pre-promotion URL uses the public chapter catalogue smoke unless it has been configured as an exact auth origin.

If the public connection check works and **Sign in with Google** is missing, check that `AUTH_ORIGIN` is set for Vercel Production. After changing it, run **Vercel apps / Verify and release** on `main` to deploy with the new value. Once the button appears, check that it opens Google and returns to the app through `/auth/callback`.

On each configured hosted origin, use a real account to check the Google redirect, callback, reload and sign-out. Open the home URL directly and confirm the session is consistent. Confirm an expired or revoked session can return to guest mode, and leave any checks you could not reproduce open on the issue. Record the deployment ID and commit without saving tokens or browser login state.

### Check the live catalogue

```sh
PLAYWRIGHT_BASE_URL=https://next-vercel-supabase-app.vercel.app pnpm --filter next-vercel-supabase-app test:smoke
```

This command opens the deployed app in desktop and mobile browsers and checks the chapter catalogue through the real Next route and Supabase service. It loads the catalogue, checks that it survives reload, then fetches it again with **Check again**. It starts no local server or fake backend.

For a protected deployment, use the [release runner](../../.github/workflows/VERCEL_RELEASES.md#how-credentials-reach-a-protected-deployment). Hosted checks disable recordings and saved login state.
