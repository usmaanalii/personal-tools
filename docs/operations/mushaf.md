# Publish and refresh Quran.com Mushaf pages

Use the [private sync workflow](../../.github/workflows/quran-mushaf-sync.yml) to publish the opening page or the full 604-page edition. The [read function](../../supabase/functions/quran-com-mushaf/) serves `/functions/v1/quran-com-mushaf/pages/<number>`. Keep raw data, credentials and checkpoints out of build artefacts and logs.

## Bootstrap page 1

The server-side [refresh module](../../supabase/functions/quran-com-mushaf/refresh.ts) builds the page-1 projection
and its checkpoint together. It uses Quran Foundation Content Sync with the
production `content.quran.read` and `content.sync.read` scopes. QCF V2 layout
comes from Mushaf 1, QPC Hafs Arabic from Mushaf 5, and canonical word
references from Quran Core 1. [Source and provenance](https://github.com/usmaanalii/personal-tools/issues/115#issuecomment-7494823203)

For a bootstrap, call `refreshPageOne(credentials, null)`. On later runs pass
the previous result as the second argument. Save the result on the server
only after a successful call. Store the projection and checkpoint together.
A null page means a required resource was unpublished. Do not serve the
previous projection in that case.

For hosted setup, apply the page-1 store migration to the approved
Supabase project. Configure the `quran-mushaf-sync-production` GitHub environment
for `main` with the `SUPABASE_PROJECT_REF` variable and the
`MUSHAF_SUPABASE_SECRET_KEY`, `QF_PRODUCTION_CLIENT_ID` and
`QF_PRODUCTION_CLIENT_SECRET` secrets. Use a dedicated Supabase server secret for
the worker. The browser roles have no grants on the store. The worker's success
and failure messages omit content, credentials and checkpoints.

Run manually from `main` with the page-one setting. Verify the scheduled refresh, recovery drill and [publication checkpoint](https://github.com/usmaanalii/personal-tools/issues/115#page-1-public-checkpoint-approved-2026-12-07) before enabling Pages.

## Publish all 604 pages

Apply the full-edition migration and deploy the `quran-com-mushaf` Edge Function
before switching the `quran-mushaf-sync-production` environment variable
`MUSHAF_SYNC_EDITION` to `full`. The worker uses the same three Quran Foundation
resources and server credentials. It validates all 604 pages and their canonical
word joins before replacing the edition. The database updates the edition and
checkpoint in one transaction and keeps the retained opening-page projection current.
An unchanged poll updates freshness without rewriting the pages. An expired
checkpoint triggers a new Content Sync bootstrap. A withdrawn resource removes
the pages and leaves a withdrawal record so a later refresh can detect restoration.

Use the manual workflow run for the first publication. Verify numbered reads for
pages 1, 2, 3, 302 and 604, one scheduled refresh, and the recovery drill before
changing the Pages hosted URL. On the deployed reader, open page 302 directly,
select a word, then navigate to page 604 and reload it.
[Prototype deployment settings](../prototype/mushaf.md#enable-the-hosted-edition)

The full-edition endpoint returns the projection for one requested page under
`/functions/v1/quran-com-mushaf/pages/<number>`. Its expected font digest comes from
`qcf-v2-font-sha256.json` in page order. The digests were verified against the
documented Quran Foundation WOFF2 files and the corresponding Content Sync glyphs.
If a CDN font changes, verify the new font's glyph mappings against the current
page before updating the digest. Run the workflow with `rebuild_edition=true`
to publish the verified digests with a fresh projection. A mismatch keeps
the page hidden and offers a retry. [Font rendering guide](https://api-docs.quran.foundation/docs/tutorials/fonts/font-rendering/)

## Monitor and recover

The worker runs daily at 04:37 UTC. Verify the database timestamp, including after unchanged polls. The full-edition freshness check runs even after a failed refresh. Investigate withdrawal or a sync age of five days immediately. Reads return 503 after seven days or when publication is missing, withdrawn or invalid. Responses exclude checkpoints and disable caching.

The read function uses `quran_mushaf_sync` in server-side `SUPABASE_SECRET_KEYS`. Set `MUSHAF_READ_ALLOWED_ORIGINS` for preview origins. Use a simple GET. Extra headers can trigger an OPTIONS request that this endpoint rejects.

A failed poll leaves the preceding revision available for retry. A revision check prevents concurrent overwrites. Disable the workflow to pause updates. Correct the cause and run manually from `main` to recover.

To verify recovery, run the workflow
on `main` with the `recovery_drill` input enabled. The first attempt blocks the
Content Sync host for that process and must fail without changing the stored
revision or sync time. The normal retry must advance both. Check that the
hosted page still loads and record the run. Prove an applied change using an
available provider update or a labelled controlled mutation. GitHub can disable
schedules on inactive public repositories, so workflow silence is insufficient
evidence of freshness.

Run `pnpm --filter edge-functions test quran-com-mushaf/tests` under Node 24 and `supabase test db` on a local migrated instance. For rollback to the [retired slug](https://github.com/usmaanalii/personal-tools/issues/137#issuecomment-7669537122), restore a compatible deployment before changing the Pages setting.

[Bootstrap run](https://github.com/usmaanalii/personal-tools/actions/runs/48675213271) · [Recovery drill](https://github.com/usmaanalii/personal-tools/actions/runs/48675430106) · [Full-edition refresh](https://github.com/usmaanalii/personal-tools/actions/runs/48739361186) · [Pages verification](https://github.com/usmaanalii/personal-tools/actions/runs/48741163777/job/149836214614)
