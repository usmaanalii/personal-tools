# Prototype accounts and public policies

Set up Google and email sign-in for [Prototype](../../apps/prototype/README.md), test account deletion or configure the public policy pages. Reading works without an account.

## Account menu

Open **Menu** or **Page menu** for **Home** and **Sign in** or **Profile**. Phones open a bottom sheet and wide screens open a popover. Choose **Close** or press Escape to return focus to the button. Account pages offer Home only. In Mushaf Reader, use **Show page controls**. In Quran Vocabulary Tracker, use **Show controls**. Storybook runs separately.

## Reading preference

Sign in and open [Profile](../../apps/prototype/profile/README.md). Choose **Edit** beside **Reading**. Select QUL 1405H, QUL 1421H or Quran Foundation 1441H and press **Save changes**. Wait for **Reading settings saved.** before returning to a reader. Guests and accounts without a saved value use QUL 1405H. A previous choice on the device is ignored.

The Supabase Auth user holds this display preference in `user_metadata.reading_edition`. The client checks the active account and the three supported values. This user-editable field has no role in authorisation. It follows the account across devices and is removed with the Auth user. No additional table or migration is required. A failed fetch offers **Retry**. A failed save keeps the selection available to retry.

Mushaf Reader, Vocabulary, Quran.com Explorer, Quran Questions & Recall and new Hifz Revision Planner entries use this edition. Existing saved locations retain their original references. [Configure full page coverage](mushaf.md#enable-the-hosted-edition) before publishing.

**Reading layout** saves **Strict Mushaf** or **Adaptive** in `user_metadata.reading_layout`. It applies to Mushaf Reader, Vocabulary Page view, Quran.com Explorer, QUL Explorer, Quran Questions & Recall and Hifz passage previews. QUL has its own edition selector. Hifz screenshot recognition always uses the printed layout.

Choose a layout in a reader to override the default for that reader and account on this device. **Use profile setting** clears the override. Guests start in Strict and have separate device settings. Adaptive text size ranges from 75% to 200% and resets when the reader is reopened.

**Translation and tafsir** stores an optional translation ID and tafsir ID in `user_metadata.reading_word_sources`. Choose **Edit** beside the heading, select **None** to clear either one and press **Save changes**. Only Profile updates the defaults. Comparing works in [Mushaf Reader](../../apps/prototype/mushaf-reader/README.md#read-a-translation-or-tafsir) or [Quran Word Sources](../../apps/prototype/quran/README.md#read-a-translation-and-tafsir) leaves them unchanged.

## Sign-in and callbacks

Profile shows the current identity, sign-out and account deletion when enabled. A guest who opens Profile can sign in and return there. The return link on Profile opens the page that led there.

The [Supabase adapter](../../apps/prototype/src/app/supabase-auth.ts) handles PKCE, browser storage and token refresh. The Quran entry removes callback parameters before loading the adapter. The shared session exposes the account ID and display label. Use a trusted origin because scripts on the same origin can read browser storage.

For a new signed-in feature, pass the account ID and `getAccountAccessToken` to its client. The adapter checks the account before returning a token. [Isolate private data by account](../application-architecture.md#state-and-navigation).

Set up the Google OAuth web client with the Supabase provider callback URI shown in the dashboard. On the hosted project this URI ends in `/auth/v1/callback`. Store the Google client secret in the provider settings. Allow the application's exact return URL separately in Supabase Auth URL Configuration. For Pages, use `https://usmaanalii.github.io/personal-tools/quran-translation-grammar/` with the trailing slash. [Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls)

Vite defaults to port 5173 and the `/personal-tools/` base, so its default reader return on localhost is `http://localhost:5173/personal-tools/quran-translation-grammar/`. For a controlled check with the root-base redirect `http://localhost:5173/quran-translation-grammar/`, run `VITE_BASE_PATH=/ pnpm --filter prototype dev --host localhost --port 5173 --strictPort` and open that exact URL. The hosted Quran API may reject local origins. The account controls remain available when chapter loading fails.

Use test accounts on an approved origin to exercise Google sign-in, consent cancellation, reload, expiry, sign-out and a second account. Disable browser recordings for these checks. Verify guest reading on the deployed build.

Vitest checks the adapter with MSW, including cleanup of denied and ambiguous return URLs. The focused Playwright journeys use built static pages and fixture provider responses to check the return path and session restoration. Hosted Google and email checks exercise the real provider separately.

The sign-in control uses Google's approved button artwork. [Google branding guidelines](https://developers.google.com/identity/branding-guidelines)

## Email sign-in links

Opening the email form focuses the address field. If you move to another control while the request is pending, the form leaves focus there when the request finishes.

If Google sign-in fails or an email link expires, request a new link with **Send sign-in link**. Once the request starts, the reader clears the previous warning and shows the status of the new request.

Enable Email and magic-link sign-in in Supabase. Enable email sign-ups for first-time users. Keep the `ConfirmationURL` variable in both the Magic Link and Confirm Signup templates so the link returns a PKCE code to the exact reader URL listed above. Open the link in the browser and device that requested it. Later sign-in requests can replace the proof key for an earlier link. [Supabase email sign-in](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [Supabase PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow)

Check authorised recipients and quotas before testing with the built-in mailer. Configure a verified sender and custom SMTP for public delivery. Disable SMTP link tracking and check delivery limits in the Supabase dashboard. [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)

On the deployed reader, request a link for a controlled test address. Open it in the requesting browser, confirm the return to `/personal-tools/quran-translation-grammar/`, reload and sign out. Check that an expired or reused link offers a fresh request and that a separate browser cannot use the original proof key. Check both sign-in orders using a verified email shared with Google, then repeat with a different address. Supabase can associate verified identities with the same user ID. The reader uses that ID for account identity. [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking)

## Account deletion

The Pages workflow enables deletion on `main` and checks the hosted Edge Function before publishing. For local checks, use a test Supabase project with the account-deletion migrations and Edge Function installed.

1. Set `VITE_ACCOUNT_DELETION_ENABLED=true` for the test build.
2. Set `ACCOUNT_DELETION_PROTOTYPE_CALLBACK` in the Edge Function environment to the exact reader URL, including the trailing slash. For existing installations, follow the [callback migration steps](../operations/account-deletion.md#configure-callbacks).
3. [Configure the callback and query pattern](../operations/account-deletion.md#configure-callbacks) in Supabase Auth and test with a controlled mailbox.

The reader starts deletion with `{"app":"prototype"}` at `/functions/v1/account-deletion/v1/intents`. It sends the current session and public key for this request and the verify, cancel and confirm operations. Keep the service role key in the function environment.

The browser storage key remains `playground-auth:<Supabase origin>` so returning readers keep their sessions. Preserve it until a migration can restore existing sessions and pending sign-in links.

Sign in and choose **Delete account**. Open the verification link in the browser that requested it. At the final confirmation, cancelling invalidates the request. Successful deletion ends the session and returns you to guest reading. If the reader says “Account deletion is still pending”, follow the [recovery procedure](../operations/account-deletion.md#recovery-and-audit).

If the link is invalid or expired, request a new one from your account. If the original session has ended, sign in and request a new link. If verification is unavailable or you’ve made too many attempts, wait before requesting another link. Only a verified response for the current account opens confirmation.

The reader auth browser tests check the callback at the static Pages path, keyboard focus and dialog fit with HTTP fixtures. For a live check, use disposable accounts and an isolated Supabase project with mail delivery. Verify cancellation, a successful deletion and rejection of the deleted account's old session. Record the revision and results on the owning issue.

## Privacy Policy and Terms of Use

Prototype’s public policy pages live at `/privacy/` and `/terms/` under the
configured Pages prefix. On `main`, the Pages build reads the
`PROTOTYPE_POLICY_EFFECTIVE_DATE` GitHub variable (`YYYY-MM-DD`) and the
`PROTOTYPE_POLICY_CONTACT` GitHub secret (a JSON object with `operator`, `email`
and `address` strings). The secret keeps these values out of Git history and
build logs. The approved values become public text in the built pages. A build
with an effective date and invalid contact configuration fails. Builds without
an effective date omit the policy links and pages.

GitHub Actions falls back separately to `PLAYGROUND_POLICY_EFFECTIVE_DATE`
and `PLAYGROUND_POLICY_CONTACT` when the corresponding new setting is empty.
To retire those fallbacks, confirm both new names in repository Actions settings
and run an authorised Pages release from `main`. In **Verify the published Pages site**,
check that **opens both public policies and reloads them under the Pages prefix**
passed. A skipped test or a release using either fallback leaves the check open.
Record the release SHA and job link on [#174](https://github.com/usmaanalii/personal-tools/issues/174)
without copying contact details. Then remove both fallbacks from the build and
verification workflows, update the release tests and repeat the hosted check.

For local verification, use synthetic contact details in
`PROTOTYPE_POLICY_CONTACT` and set `VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE`
before building and running the Pages browser checks. Keep real contact
details out of local test fixtures and tracked files.
