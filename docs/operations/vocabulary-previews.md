# Quran Vocabulary Tracker preview cleanup

Opening a PR never enables learning. A reviewer opts in for one trusted Prototype branch. The [shared cleanup job](../../.github/workflows/README.md#clean-up-opted-in-previews) can then remove its origin and flag on merge or unmerged close. It also checks registrations hourly and on manual dispatch from `main`. A missed event needs no replay.

## Set up cleanup

Get approval for configuration changes and any removal of old settings. Leave the repository variable `QA_VOCABULARY_CLEANUP` unset until the inventory agrees. Keep the existing [QA access restrictions](../../.github/workflows/README.md#supabase-qa-preview-access).

1. In [GitHub environments](https://github.com/usmaanalii/personal-tools/settings/environments), check that `supabase-qa-previews` only allows `main`. The job uses the built-in read-only token for repository contents, PRs and issue comments. It runs the tests and script from `main` without installing PR code.
2. Reuse `SUPABASE_QA_ACCESS_TOKEN` for `personal-tools-qa` (`bponobzvbmaxxawybiac`). Cleanup only needs [Edge Function secrets read](https://supabase.com/docs/reference/api/v1-list-all-secrets) and [write](https://supabase.com/docs/reference/api/v1-bulk-create-secrets). The existing Reader job needs its other grants. No service key, database access or production credentials are needed.
3. Add **environment secret** `VERCEL_PREVIEW_TOKEN`. Use an expiring [project-scoped token](https://vercel.com/docs/accounts/access-tokens) for [personal-tools-preview](https://vercel.com/usyyys-projects/personal-tools-preview/settings/environment-variables) only. Select project `prj_aCJvnluktZnEVpvyR2g4BF7IpeqQ` in team `team_MZ10t1hz7YShThLCkaopqpe6`. The account must be able to [list project variables](https://vercel.com/docs/rest-api/projects/retrieve-the-environment-variables-of-a-project-by-id-or-name) and [delete one by ID](https://vercel.com/docs/rest-api/projects/remove-an-environment-variable). The job never requests decrypted values. Project scope can still grant wider rights within that project. Keep the token out of builds and rotate it before expiry.
4. Inventory the [QA Edge Function secrets](https://supabase.com/dashboard/project/bponobzvbmaxxawybiac/functions/secrets) and Vercel branch flags. Set **environment variable** `QA_VOCABULARY_PERMANENT_ORIGINS` to the exact approved origins to retain, comma-separated in their current order, or the literal `none`. Include any legacy origins that must stay. Use canonical HTTP or HTTPS origins without paths, trailing slashes, spaces or duplicates. Keep a private record of the complete approved list.
5. Verify the current value of `QURAN_VOCABULARY_ORIGINS` using the recipe below. Review unknown or stale entries separately. Never infer permission to delete them from a branch name. Once approved, set the [repository variable](https://github.com/usmaanalii/personal-tools/settings/variables/actions) `QA_VOCABULARY_CLEANUP` to `true`. This switch controls Vocabulary alone. Run **Prototype / Sync Supabase QA access → Run workflow** on `main` and inspect **Clean up opted-in previews**. Every run can remove **all** eligible closed registrations for every enabled feature.

## Enable one preview

1. Follow [Prototype PR review](../../apps/prototype/README.md#review-a-prototype-pr). Use a fresh branch, a human owner, collaborator or member and a same-repository PR targeting `main`. Verify the Vercel bot's **Ready** branch link against the current head. Check the QA function and [private catalogue](../architecture/quran-vocabulary-identities.md#publish-the-private-library-catalogue).
2. Coordinate one editor. Pause cleanup by setting `QA_VOCABULARY_CLEANUP` to `false` and wait for queued and running jobs to finish. The job rechecks both providers before each write, but neither the Actions lock nor those reads can prevent a dashboard edit between the last read and the write.
3. Reconstruct the existing QA list and verify its digest before editing. Start with permanent origins in configured order, omitting `none`. Append all registered branch origins sorted lexicographically, then join with commas and no spaces or newline. If empty, use only `https://disabled.invalid`. This reserved address keeps the [function](../../supabase/functions/prototype-quran-vocabulary-tracker/index.ts) configured without admitting a real preview. Remove the placeholder when adding a real origin.

   Set `candidate` to that exact string. With the authenticated Supabase CLI 3.0.0 and `jq`, compare the two lines below. The temporary working directory keeps the CLI from changing the checkout's linked project. Stop if the digest is missing or differs.

   ```sh
   printf '%s' "$candidate" | shasum -a 256
   supabase secrets list --remote=bponobzvbmaxxawybiac --workdir "$(mktemp -d)" -o json |
     jq -r '.[] | select(.name == "QURAN_VOCABULARY_ORIGINS") | .value'
   ```

4. Add the exact new branch origin to the sorted preview portion. Update **only** `QURAN_VOCABULARY_ORIGINS` in QA, then check its new digest and the preflight below.
5. In the preview project's **Environment Variables**, create `VITE_QURAN_VOCABULARY_LEARNING=true` for **Preview** and the exact Git branch only. In the variable's note (`comment` in the API), enter `qa-vocabulary #<PR number> <branch origin>` with single spaces. For example, `qa-vocabulary #123 https://personal-tools-preview-git-example-usyyys-projects.vercel.app`. Use the bot's actual URL. Create the flag after opening the PR and finish edits before closing it. Leave the Pages switch and project-wide variables alone.
6. Re-enable cleanup, dispatch the workflow on `main` and check the job. Rebuild that preview and verify the deployed commit before testing. An existing build retains its compiled flag.

## Verify cleanup

Before rollout, run `node --test scripts/preview-access/*.test.mjs` from the repository root with the Node version in `.nvmrc`. The tests simulate provider failures, changed settings, forked PRs and reused branches without credentials.

For a hosted check, wait for this workflow on `main` and approved setup. Use two authorised PRs A and B with distinct registered branches. Save the starting digests, branch variable IDs and heads privately. Record each [workflow run](https://github.com/usmaanalii/personal-tools/actions/workflows/preview-access.yml) and result. Obtain normal merge approval separately.

| Action                                         | Expected result                                                                                                                                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keep A and B open and run the workflow         | Both flags and origins remain. An unregistered PR gets neither setting.                                                                                                                                                   |
| Merge A while B stays open                     | Only A's flag disappears. QA matches the list without A. A gets 403 and B still gets 204.                                                                                                                                 |
| Close B without merging                        | B's flag disappears. B gets 403. Permanent origins remain, or the digest matches the placeholder if the list is empty.                                                                                                    |
| Dispatch again, then check the next hourly run | No further changes. Compare the digest, update time and remaining variable IDs.                                                                                                                                           |
| Simulate provider refusal locally              | Run `node --test --test-name-pattern='refused' scripts/preview-access/cleanup*.test.mjs`. A failed QA write keeps the flag. After a failed Vercel deletion the retry only deletes the flag. Keep live credentials intact. |

For the read-only preflight, set `origin` to each recorded branch origin and run the following command. Expect 204 and an exact `access-control-allow-origin` for a retained origin. A removed origin returns 403 without that header. No sign-in or learning records are required.

```sh
curl -i -X OPTIONS -H "Origin: $origin" -H 'Access-Control-Request-Method: POST' \
  https://bponobzvbmaxxawybiac.supabase.co/functions/v1/prototype-quran-vocabulary-tracker/v1/me/learned-words/status
```

## Recover or pause

- The job verifies the PR, branch tip if present, flag lifetime and scope, bot link and exact digest. It removes one origin, checks the new digest and deletes that branch flag by ID. The flag is the recovery record. A failure stops Vocabulary cleanup for that run. Other enabled features can still finish. Fix the provider error and dispatch again or wait for the next hourly run. If the write succeeded but its response was lost, the next run recognises the saved state.
- If a PR reopens, a branch moves, another PR uses the branch or origin, or a provider inventory is incomplete, inspect the current PRs and deployments. Wait for a Ready bot row if necessary. An interrupted cleanup can leave one closed flag with its origin already absent. Finish that deletion before adding another preview. A reopened PR needs fresh approval to restore removed settings.
- For an unknown digest, missing secret, unmarked flag or disputed owner, pause as above. Compare the private inventory with every active preview, permanent origin and approved change. If the exact list cannot be recovered, leave it alone and ask the QA owner. With explicit approval, update only the QA secret using the same recipe, verify its digest, then remove only the confirmed stale branch variable by ID. Never delete a variable by key alone. Repeat the preflights and check the remaining IDs before resuming.
- To pause Vocabulary alone, set `QA_VOCABULARY_CLEANUP` to `false` and wait for queued and running jobs to finish. Revoking the shared Vercel token affects every consumer. Coordinate that separately if retiring the job or rotating credentials. Restore any still-required preview through the opt-in steps. Cleanup never changes application data, existing deployments, sessions or production.
