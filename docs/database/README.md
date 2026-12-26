# Database guide

The [generated schema reference](schema.md) describes the application database after applying the Supabase migrations. It includes columns, constraints, indexes, foreign keys, row level security (RLS) policies and direct grants.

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

**Account deletion.** `account_deletion.intents` tracks confirmation and claim state for a user. It references `auth.users` and cascades when the user is deleted. The separate `account_deletion.audit` table tracks deletion progress so an audit entry can survive that cascade. The account deletion Edge Function uses service-role routines to confirm and reconcile deletions.

**Quran.com mushaf.** `public.quran_mushaf_edition` identifies the active revision. `public.quran_mushaf_pages` holds its page projections. The publication routine replaces the edition and pages in one transaction and also refreshes the legacy page-one projection in `public.quran_mushaf_page_one`.

### Recitation Book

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

## Tool choice and scope

| Option                                                                   | Version reviewed                                              | Result                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------ | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [tbls](https://github.com/k1LoW/tbls/tree/v1.97.0)                       | v1.97.0, MIT                                                  | Generates GitHub Markdown, Mermaid and schema diffs. Its [PostgreSQL driver](https://github.com/k1LoW/tbls/blob/v1.97.0/drivers/postgres/postgres.go) does not collect RLS policies or grants. Adopting it would add an external binary and still require a catalogue query for access rules. |
| [PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) | PostgreSQL 17, PostgreSQL License                             | Schema-only dumps include policies and grants. Producing Markdown and diagrams would require parsing SQL dumps or adding a second tool.                                                                                                                                                       |
| [SchemaSpy](https://github.com/schemaspy/schemaspy/tree/v7.0.2)          | v7.0.2, LGPL-3.0                                              | Generates HTML and relationship diagrams using JDBC. The HTML output and Java toolchain add work for the checked-in Markdown and Mermaid format.                                                                                                                                              |
| PostgreSQL catalogue query and Python standard library                   | PostgreSQL 17 from the pinned Supabase CLI 3.0.0, Python 3.9+ | Reuses the existing database image and reads the metadata needed for one Markdown file. The catalogue query uses no third-party database driver.                                                                                                                                              |

tbls accepts a database connection string and runs with the supplied role permissions. The workflow requires neither the tbls binary nor hosted database credentials.

The generator reads PostgreSQL catalogue metadata in a read-only transaction over loopback inside the local database container. It has no connection-string option and does not query application rows or export routine bodies, database comments or Supabase credentials. Defaults and policy expressions are schema text, so keep secrets out of migration definitions.

The reference covers `public` and `account_deletion`. Extension-owned objects are excluded. `auth.users` appears as a foreign key target without listing its columns or grants. The grants table lists direct access to application schemas, relations, columns, sequences and routines. It omits owner entries and does not calculate role inheritance or effective access.
