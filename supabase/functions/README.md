# Edge Functions

Use this workspace to change an API operation, test a handler or prepare a backend release. Run commands from the repository root with Node 24 and the [workspace dependencies](../../README.md#run-locally).

| Function                             | Access                                                               | Setup                                                                                            |
| ------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `quran-reader`                       | Public. Only the chapter catalogue allows server GET without Origin. | [Content, search, dictionaries and coverage](quran-reader/README.md)                             |
| `mushaf-reader`                      | Public numbered pages from allowed origins                           | [Publish and refresh an edition](../../docs/operations/mushaf.md)                                |
| `prototype-quran-vocabulary-tracker` | Verified non-anonymous session                                       | [Learning records and private catalogue](../../docs/architecture/quran-vocabulary-identities.md) |
| `account-deletion`                   | Gateway JWT check and active session                                 | [Callbacks, proof and recovery](../../docs/operations/account-deletion.md)                       |

See [contracts](../../docs/architecture/edge-function-contracts.md) for route behaviour and [shared schemas](../../packages/api-contracts/README.md) for browser and Deno imports.

## OpenAPI catalogue

Generate either OpenAPI 3.1 document. Generation uses local schema and route metadata. It runs without Supabase, credentials or provider access.

```sh
mkdir -p dist/openapi-local
pnpm --silent api:spec full > dist/openapi-local/full.openapi.json
pnpm --silent api:spec public-candidate > dist/openapi-local/public-candidate.openapi.json
```

Keep the full document local. The public reference groups twelve `quran-reader/v3` reads under **Quran Translation & Grammar**, including the five [Quran.com Content Explorer reads](../../docs/architecture/edge-function-contracts.md#qurancom-content-explorer). It also lists numbered Quran.com Mushaf pages. These reads require an approved browser origin. The chapter catalogue also accepts server GET requests without an `Origin` header.

[Supabase configuration](../config.toml) and function entry points determine the active operations. Exclude refresh jobs, local previews, database calls and CORS preflight. Use shared Zod schemas and document constraints such as matching continuations in operation descriptions.

### Export a prototype contract

Pass the OpenAPI `operationId` values after `--only`. For example, a chapter picker needs one read. A reader that marks learned words needs a verse page and a signed-in status lookup.

```sh
pnpm --silent api:spec public-candidate --only listQuranChapterCatalogue
pnpm --silent api:spec full --only getQuranVersePage listVocabularyOccurrenceStatuses
```

The generator writes one OpenAPI document to stdout. Each operation keeps its parameters, response schemas and access rules. Unknown IDs and signed-in IDs outside `full` stop generation before any JSON is written. Keep selected documents local. The Pages build always publishes the complete approved subset.

For the combined example, request `include=words`. Derive each occurrence from chapter, verse and position. Send at most 200 occurrences per status request within the 4,096-byte body limit. Skip the call for guests or pages without words. If Learning fails, keep the verses readable and show that status is unavailable.

### Change an operation

Update the route declarations used by the handler and the matching operation in `scripts/api-docs/`. Reuse the handler's request and response schemas. Remove the catalogue entry when removing a route, and keep a deprecated entry while its compatibility route still serves requests. Changes to the public subset require owner approval.

Regenerate the reference with the commands above. Run `pnpm test:api-docs` (Node 24, Python 3.11 or later, and the frozen viewer install below) and `pnpm test:functions`. The first checks the OpenAPI structure and routes against the active deployment configuration. For each added or changed operation, use a representative handler test to check the status, response body and relevant headers against the generated OpenAPI document. Include a no-body response or an alternate outcome when callers depend on that distinction. Hosted gateway behavior is verified separately.

The downloadable OpenAPI 3.1 JSON can be used with another viewer. Scalar is installed separately from the generator, and Redocly validates the document in the test suite.

### Preview the API reference

Keep Scalar in the standalone `scripts/api-docs` package so viewer updates leave the application lockfile unchanged. Install the viewer with its frozen lockfile.

```sh
pnpm --dir scripts/api-docs --ignore-workspace install --frozen-lockfile --ignore-scripts
```

Run one of the following commands to generate and serve the selected reference. Open the loopback URL printed by the command. Use the viewer's download link to open the original OpenAPI JSON.

```sh
pnpm api:preview full
pnpm api:preview public-candidate
```

The preview uses the production Pages base path and serves the local Scalar bundle and JSON without a backend. Run `pnpm api:build public-candidate` to generate static files without starting a server, or `pnpm test:api-docs` to check generation and the loopback preview. Each scope builds into its own directory under `dist/openapi-local`.

### Build the Pages reference

After installing the viewer, run `pnpm build:pages` and `pnpm test:pages` to build and verify the combined site locally. To regenerate just the public reference in an existing build, run `pnpm api:build pages "$(git rev-parse HEAD)"`. Use a clean checkout when verifying a source revision.

The Pages workflow builds the approved reference under `apps/prototype/dist/api-docs/`, records the source revision in the OpenAPI description, and checks the assembled artifact before upload. The viewer offers the OpenAPI JSON for download and disables live API requests. The existing Pages release workflow publishes and smoke-tests the site. [Release procedure](../../.github/workflows/README.md#combined-pages-artifact-and-storybook)

## Tests

Use [`pnpm test:functions:api`](../../docs/database/ownership.md#verify-locally) for real local HTTP tests. The independent Node configuration runs `*/tests/**/*.api.spec.ts` without MSW. It includes `pnpm test:ownership` checks, then installs test-only data and exercises Auth, cancellation and Data API policies. Keep the existing handler suite for detailed provider and error cases.

```sh
pnpm test:functions
pnpm --filter edge-functions test:coverage
pnpm --filter edge-functions check:deno # requires Deno 2.9.6
```

`pnpm test:functions` checks the [consumer bundles](../../packages/api-contracts/README.md#verification-and-deployment) before running the handler tests.

Vitest runs real handlers against MSW responses and rejects unexpected outbound requests. No hosted credentials are needed. The [test setup](tests/) is shared. Keep each function's tests in its own `tests/` directory. Coverage excludes Deno entry points. Verify secrets, gateway authentication and hosted CORS separately.

### Database tests

With Docker and Supabase CLI 3.0.0, start a disposable instance with `supabase db start` and run `supabase test db`. Keep [pgTAP suites](../tests/database/) under the native test root. The Mushaf suite reconnects as `authenticator` to preload `safeupdate` and checks that `service_role` cannot update without a WHERE clause. See [schema generation](../../docs/database/README.md) and [CI coverage](../../.github/workflows/README.md#database-verification).

## Reuse a handler

On the server, [createReaderHandler](quran-reader/reader-http.ts) takes an origin list and just the reads a prototype needs. For example, `createReaderHandler({ origins, lane: { page } })` serves Lane without credentials, coverage or an index. See [Reader composition](quran-reader/README.md#compose-reader-sources) for the combined setup.

For a single word, [word composition](quran-reader/word-composition.ts) accepts a word reader and optional morphology and dictionary readers. Each dictionary supplies only its [page operation](quran-reader/dictionary-pages.ts). The HTTP handler wires the same sources into standalone reads. A word reader has no dependency on dictionary coverage indexes.

For personal learning, the [endpoint](prototype-quran-vocabulary-tracker/endpoint.ts) verifies the session before it binds the account to [storage](prototype-quran-vocabulary-tracker/storage.ts). Reads use the caller’s credentials. Only learn, remove and undo use the service role for writes. The [learning operations](prototype-quran-vocabulary-tracker/learning.ts) take occurrences and removal receipts. Keep bearer tokens and database column names in the adapters.

Learning gives authentication, storage reads and translation lookup one eight-second budget per request. A shared vocabulary index load has its own eight-second budget. A caller can stop waiting without cancelling another caller’s load. Cancellation before a write prevents dispatch. Once storage has received the request, wait for the receipt and reconcile an uncertain result before retrying.

Use a simple GET from an allowed browser origin for numbered Quran.com Mushaf pages. Extra request headers can trigger an OPTIONS preflight, which the handler rejects with `405` and `Allow: GET` on a valid page. The database read stops on disconnect or after eight seconds. Among Reader v3 operations, only the chapter catalogue accepts a server GET without an Origin header.

## Development and deployment

Check the [ownership inventory](../ownership.yaml) and [adoption guide](../../docs/database/ownership.md) before registering an endpoint.

Keep provider credentials out of frontend configuration and test fixtures. Apply required migrations first.

The [Pages release workflow](../../.github/workflows/README.md#edge-function-releases) deploys affected, eligible functions from the repository root with pinned Supabase CLI 3.0.0. It verifies each selected function before Pages publication. Keep each function's `deno.json` and `deno.lock` with its entry point and retain the relative imports into `packages/api-contracts`.

For an approved manual recovery of the Quran reader, check out the compatible revision and generate all four bundles from the repository root.

```sh
pnpm --filter edge-functions reader:assets
```

Use the Docker bundler and the explicit target with CLI 3.0.0. Deploy each named function from the complete repository root using `supabase functions deploy <function> --remote=<existing-project-ref> --yes`. Docker includes the assets declared in `supabase/config.toml`. Keep the attribution and notices from the guarded generators. Use the recovery workflow to reconcile release history after a manual deploy.

### Quran.com Mushaf page 1 refresh

[Bootstrap page 1](../../docs/operations/mushaf.md#bootstrap-page-1) with its sync checkpoint. A withdrawn resource must stop serving.

### Quran.com Mushaf full edition

[Publish the numbered edition](../../docs/operations/mushaf.md#publish-all-604-pages) before enabling navigation. [Check freshness and recover a failed sync](../../docs/operations/mushaf.md#monitor-and-recover).

### Account deletion

Follow [the deletion procedure](../../docs/operations/account-deletion.md) for both apps, including email verification, pending claims and rollback. See [privacy operations](../../docs/operations/account-deletion.md#prototype-privacy-operations) for retention, credential rotation and reports.
