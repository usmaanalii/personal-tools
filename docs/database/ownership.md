# Who owns a Supabase resource?

[The inventory](../../supabase/ownership.yaml) records source identities after migration replay. It cannot tell you which version a hosted project runs. Each group assigns its owner to every listed identity. A routine includes its input types, even for trigger functions. Indexes, constraints, triggers and owned sequences follow their parent.

## Add a capability

1. Ask whether deleting the experiment would remove the purpose of its data and API. If so, register an active prototype with its source and purpose. A shared capability needs actual consumers and a domain or platform lifecycle of its own. Possible reuse alone is insufficient.
2. Choose an immutable ID such as `reading_lab`. Use lowercase ASCII snake_case beginning with a letter, with single underscores between alphanumeric segments. Avoid broad subjects like `quran`. Routes, titles, folders and providers can change independently. Keep retired IDs reserved.
3. Use `prototype_reading_lab__entries` for a table or view and `prototype_reading_lab__save_entry` for a routine. Use the same syntax for suffixes. Count the entire identifier, including any index or constraint suffix, against 63 bytes. Use ordinary domain columns. A dedicated table needs no extra ownership column. Replace underscores with hyphens for `/functions/v1/prototype-reading-lab-entries`. Declare the owner explicitly because different IDs and suffixes can produce the same slug.
4. For shared objects use the capability schema or prefix, for example `account_deletion.intents`, `quran_com_mushaf_pages` (illustrative) or `quran-reader`. [#137](https://github.com/usmaanalii/personal-tools/issues/137) S7 replaced `quran` and `quran-mushaf`. S9 retired `hello` in favour of chapters. Keep Hello World's canonical name `hello-world` separate from live endpoints.
5. Run `supabase migration new prototype_reading_lab_create_entries` and edit the new file in [the ordered history](../../supabase/migrations). Link to it from feature docs. Preserve applied SQL and filenames. Regenerate [the reference](README.md) where applicable.
6. When adding account-owned data, document how account deletion removes it. Test that deleting one account removes its data while preserving another account’s data.
7. Keep the adapter with its prototype or service and bind operations to fixed objects. Share browser-safe operation schemas in [API contracts](../../packages/api-contracts/README.md). Keep rows, provider models and credentials behind the adapter.
8. Register the exact resources, tests and [release path](../../.github/workflows/README.md#edge-function-releases). Pages selects configured entries. Adding ownership alone never deploys anything. Apply compatible migrations before functions and verify functions before releasing clients. Verify the feature from the client through the API to the database and repeat the check on the hosted release. Record the revision, commands, observed results and outstanding checks on the feature issue.

## Access and retirement

Names convey no authority. Two apps with the same user token act as the same user. Never select a table or grant access from a route, prototype ID, Origin or key name. Keep private schemas private. Specify exposure, grants, revokes, RLS and policies separately. Explicitly grant routine execution. Prefer invoker functions and security-invoker views. Restrict other views to internal roles. Definers need a fixed safe search path, qualified names and caller checks. Authorise privileged requests on the server and keep Mushaf publication server-only. Exercise anonymous, owner and other-user access through every surface.

Before a second prototype adopts data, review real callers and agree on a shared owner. Preserve one dataset and compatible reads and writes. Record each temporary alias with its reason, replacement, transition owner and removal condition. Remove it after verifying consumer cutover and release. For retirement list exact dependants and data disposition, then transfer resources or use an authorised forward migration. Never delete by wildcard or automatic cascade. Remove declarations after retirement and reserve the ID once all resources and aliases are gone.

## Verify locally

Use Node 24, pnpm 9.5.0, Python 3.11 or newer, Docker and Supabase CLI 3.0.0. Share the checkout with Docker, leave the local Supabase ports free (including 54321 and 54322) and allow space for the images. From the repository root run

```sh
pnpm install --frozen-lockfile
pnpm hooks:install
pnpm test:functions:api
```

The command type-checks the HTTP tests, runs the ownership cases and replays migrations in a unique project under `.e2e/`. It compares the PostgreSQL catalogue and Edge sources with the inventory before installing any HTTP examples. Use `pnpm test:ownership` for the database and ownership checks alone. Both commands stop their own project without a backup, including on test failure. If the process is killed, check the printed project path and stop only that project with `supabase stop --no-backup --workdir <printed-path>`. Never pass hosted credentials.

### Reading Lab example

The [checker examples](../../scripts/ownership/check.test.mjs) declare two experiments with the same table suffix, a shared search routine and a manual Edge release. Put live resources directly under their owner. Use `release: pages` for a configured Pages target or `release: manual` with a repository-relative `procedure` for a documented release outside that selector. An unconfigured manual function uses the CLI defaults. Reserve `legacy` for the exact names that need an exception. A missing, extra or misnamed object fails the check. Review the choice of shared owner and each retirement condition separately.

[Reading Lab SQL](../../supabase/tests/database/ownership/entries.inc) is test-only. Authenticated owners insert and read entries, then update them directly or through an invoker RPC. Other users see no rows. Anonymous callers lack access. The [pgTAP case](../../supabase/tests/database/ownership/entries.test.sql) includes the fixture in a transaction and rolls it back. To run the native suite separately on a fresh disposable checkout, use `supabase db start`, `supabase test db`, then `supabase stop --no-backup`.

The HTTP run commits the same fixture and waits for PostgREST to recognise it. [Data API tests](../../supabase/functions/ownership/tests/entries.api.spec.ts) use ordinary requests. [Cancellation tests](../../supabase/functions/account-deletion/tests/cancel.api.spec.ts) use confirmed local users and fresh intents. Only setup and independent database observations need privileged access. The current handler returns a 409 problem with `INVALID_INTENT` for a different user or session. A request with just the local API key reaches the handler and returns 401. A malformed bearer receives the gateway's own 401. The suite runs serially without retries. Keep new HTTP cases in `<function>/tests/*.api.spec.ts`.

Use `pnpm test:functions` for handler behaviour with intercepted providers and `pnpm --filter edge-functions check:deno` for frozen entry graphs. Handler coverage measures Node execution only. SQL checks prove database rules. The local HTTP suite exercises the real gateway, Auth, Edge Runtime and database without a browser. It cannot establish older client compatibility, hosted grants, deployment, provider uptime, email delivery, deletion or browser CORS. Verify those boundaries in the owning feature's release and browser checks.
