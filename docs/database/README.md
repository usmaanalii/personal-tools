# Database guide

Check [resource ownership](ownership.md) before adding or retiring tables, routines or APIs.

The [generated schema reference](schema.md) describes the application database after applying the Supabase migrations. It includes columns, constraints, indexes, foreign keys, row level security (RLS) policies and direct grants.

Before releasing QUL 1405H, apply the Hifz Revision Planner and Quran Questions & Recall migrations (`20261226151220` and `20261226151227`). The first uses 1421H bounds for the 568 pages that match and supplies separate ranges for the other 36. Recheck all 604 ranges against the [bundled pages](../prototype/mushaf.md#qul-1405h) when either edition changes. The second accepts 1405H for the original question and additional passage locations.

## Regenerate the reference

From the repository root, with Docker, Supabase CLI **3.0.0** and Python 3.9 or later, start a disposable local database. Use an instance you can discard when you finish.

```sh
supabase db start
python3 scripts/database-docs/generate.py
python3 scripts/database-docs/generate.py --check
supabase stop --no-backup
```

Start from a clean database so the CLI applies the current migrations. Review the diff in `schema.md` and include it with the migration. The [database CI workflow](../../.github/workflows/database-tests.yml) runs the same check against its disposable instance and fails if the reference or its image needs regeneration.

The reference embeds a PNG image and keeps the Mermaid source below it. When a migration changes foreign keys, install [Mermaid CLI 11.12.0](https://github.com/mermaid-js/mermaid-cli/tree/11.12.0) and run the same generation command. Include both `schema.md` and `relationships.png` in the change.

```sh
npm install --global @mermaid-js/mermaid-cli@11.12.0
```

The generator renders the PNG from the same Mermaid source and records that source's hash in the image. CI checks the hash without installing Mermaid CLI or Chromium. The foreign key table lists the relationships in text.

## Domains

| Data                       | Where to check behaviour and access                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Deletion intents and audit | [Account deletion](../operations/account-deletion.md#recovery-and-audit). Intents cascade with the user. The private audit survives. |
| Quran.com Mushaf           | [Edition publication](../operations/mushaf.md). One transaction updates the revision, pages and opening-page projection.             |
| Learned words              | [Learning records and catalogue](../architecture/quran-vocabulary-identities.md#learning-records)                                    |
| Study questions            | [Private questions and attachments](../../apps/prototype/quran-questions-recall/reference.md#data-api)                               |
| Design decisions           | [Owner permission and publication](../design/history.md#review-and-publish)                                                          |
| Workouts and plans         | [Workset](#workset)                                                                                                                  |

### Workset

The [Workset migration](../../supabase/migrations/20261229075206_workset_training_sync.sql) creates a row per workout and a single settings row for the owner-only [training log](../../apps/workset/README.md). The settings row holds the current revision, equipment, exercise profiles, plans and corrections to imported sessions. Reads return settings and logged workouts. Imported workout rows preserve the original history separately. Saving checks the expected revision and writes all changes in one transaction. A stale save returns a conflict so the device can reconcile with the current revision.

The Site restricts access to its owner. Its server supplies the deployment key to Supabase, which checks it against a digest provisioned outside the migration. A publishable API key alone cannot access the records. The [owner migration](../../supabase/migrations/20261229184831_workset_owner_sync.sql) also supports the Vercel preview. Supabase compares the signed-in user ID with the single provisioned owner. A different account cannot read or change workouts. Both clients use the same revision and save functions.

Provision `owner_id` on the existing settings row using the verified Supabase Auth ID. Set `seed_gzip_base64` to the original UTF-8 CSV compressed with gzip and encoded as base64. This preserves all source fields for backups and feeds the same importer as the Site. Keep the ID and export outside Git. Neither client can replace them. Deleting the account clears the mapping and leaves the archive intact.

The [database tests](../../supabase/tests/database/workset/sync.test.sql) check both access paths, cross-client saves and denial of unrelated accounts.

The records belong to the Site deployment and have no link to a Supabase Auth user. Deleting a Supabase account leaves them intact. To retire the deployment, export the archive first, disable its access, and have the database owner remove both the settings row and the workout rows.

### Hifz Revision Planner

Before enabling Foundation saves, verify that `public.quran_mushaf_pages` contains the published edition. The database accepts a passage when its first and last aayah form a valid interval that intersects the selected page. A passage may extend across either boundary. A missing Foundation page blocks a new save. The [migration](../../supabase/migrations/20261225235048_hifz_page_overlap.sql) pins QUL 1421H bounds from the first and last non-null word references in each bundled page. Foundation 1441H uses word references from its own published projection.

The trigger leaves existing enrolments intact. After applying the migration in staging, run this read-only check as the migration owner. Review any nonzero count before rollout. Check publication first for missing pages. The query returns counts without learner identifiers.

```sql
with passages as (
  select edition, hifz_private.page_bounds(edition, page) as bounds,
         int4range(first_aayah[1] * 1000 + first_aayah[2],
                   last_aayah[1] * 1000 + last_aayah[2], '[]') as passage
  from public.prototype_hifz_pages
)
select edition, count(*) filter (where bounds is null) as missing_page,
       count(*) filter (where not (bounds && passage)) as outside_page
from passages
group by edition;
```

## Reference scope

The [catalogue query](../../scripts/database-docs/catalog.sql) reads PostgreSQL metadata directly so the reference includes policies and grants alongside schema structure.

The generator reads PostgreSQL catalogue metadata in a read-only transaction over loopback inside the local database container. It has no connection-string option and does not query application rows or export routine bodies, database comments or Supabase credentials. Defaults and policy expressions are schema text, so keep secrets out of migration definitions.

The reference covers `public` and `account_deletion`. Extension-owned objects are excluded. `auth.users` appears as a foreign key target without listing its columns or grants. The grants table lists direct access to application schemas, relations, columns, sequences and routines. It omits owner entries and does not calculate role inheritance or effective access.
