# API contracts

`@scratch-pages/api-contracts` owns browser-safe Zod 4 schemas and inferred TypeScript types for the Supabase HTTP APIs. Both frontends and the edge handlers consume it. It contains no provider models, database access, secrets, runtime configuration, or server initialization. Source TypeScript is consumed directly; no build or code generation step is required.

Install from the repository root with `pnpm install`. Import the relevant subpaths:

```ts
import {
  ChapterCatalogueSchema,
  VersePageSchema,
} from '@scratch-pages/api-contracts/quran-reading'
import {
  SearchPageQuerySchema,
  SearchPageResponseSchema,
} from '@scratch-pages/api-contracts/quran-search'
import { ProblemDetailsSchema } from '@scratch-pages/api-contracts/error'
```

For a client that consumes OpenAPI, [export only the operations it calls](../../supabase/functions/README.md#export-a-prototype-contract). A single document can combine Reader and signed-in Learning operations.

## Start a prototype

Add `"@scratch-pages/api-contracts": "workspace:*"` to the app’s dependencies and run `pnpm install` at the workspace root. Each service works without importing Prototype or its session configuration.

- **Reader only** — Import `VersePagePathSchema`, `VersePageQuerySchema` and `VersePageSchema` from `quran-reading`. The query accepts strings from the URL. Omit `include` for plain text or pass `include=words` for word positions. The older query export from `quran-word-details` still works but loads dictionary schemas too.
- **Learning only** — Import `VocabularyBatchRequestSchema` and `VocabularyStatusResponseSchema` from `quran-vocabulary`. Send the signed-in user’s bearer token with the status request. Match results by occurrence and keep `unresolved` distinct from `unknown`.
- **Both** — Use `occurrenceKey({ chapter: page.chapter, verse: verse.number, position: word.position })` from `quran-reading` for each returned word. Skip Learning for guests and pages without words. Keep the text readable if the status request fails. See the [batch and request limits](../../supabase/functions/README.md#export-a-prototype-contract).

Validate untrusted JSON with the schemas at the HTTP boundary. Code that receives validated data can import just the types. These imports add no runtime JavaScript.

```ts
import type { VersePage } from '@scratch-pages/api-contracts/quran-reading'
import type { VocabularyStatusResponse } from '@scratch-pages/api-contracts/quran-vocabulary'
```

## Quran Reader v3

Use the shared schemas at the wire boundary. The [Reader v3 route matrix](../../docs/architecture/edge-function-contracts.md#quran-reader-v3) lists the paths, limits and source statuses.

| Export                            | v3 contract                                                                                                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quran-reading`                   | `ChapterCatalogueSchema` for chapters and `VersePageSchema` for verse pages with attributed translation text. Word identities inherit chapter and verse from their enclosing page. |
| `quran-search`                    | `SearchPageQuerySchema` and `SearchPageResponseSchema` for bounded search results with opaque continuation.                                                                        |
| `quran-coverage`                  | `CoverageLookupRequestSchema` and `CoveragePageResponseSchema` for canonical word occurrences and root coverage.                                                                   |
| `quran-word-details`              | `WordOccurrencePathSchema`, `WordOccurrenceQuerySchema` and `WordOccurrenceResponseSchema` for canonical occurrence and requested dictionary or grammar sections.                  |
| `quran-lane` and `quran-mufradat` | `LaneCollectionSchema` and `MufradatCollectionSchema` for paginated articles with source provenance.                                                                               |
| `error`                           | `ProblemDetailsSchema` for v3 errors.                                                                                                                                              |

Use `dictionary-lookups` for exact keys, `quran-com-mushaf` for numbered pages, `account-deletion` for intents and `quran-vocabulary` for learning. See [exports](package.json) and [access rules](../../docs/architecture/edge-function-contracts.md).

Keep provider and storage formats in their adapters. Validate responses at the client boundary even if the server also validates them. Versioned business errors use Problem Details. Handle gateway errors separately.

## Verification and deployment

Run `pnpm --filter @scratch-pages/api-contracts test` to build three small browser consumers in memory. The [bundle tests](consumer-bundles.test.mjs) import verse pages, learned-word status, and both together through the package exports. Each run reports the gzipped size of each minified esbuild bundle in bytes. Size changes alone never fail the build.

Each build checks which modules esbuild reads. Reader and Learning each allow their own schema file and Zod. The combined build allows both schema files and Zod. If a check fails, review the unexpected imports before allowing another module.

Use `import * as z from 'zod'` when adding schemas here. In isolated Reader and Learning builds, esbuild retained unused locales with `import { z } from 'zod'`. Vite produced identical bundles with both forms.

From the repository root:

```sh
pnpm test:all
pnpm typecheck:all
pnpm lint
pnpm --filter edge-functions test:coverage
pnpm --filter edge-functions check:deno # Deno 2.9.6
```

Handler tests validate real HTTP responses with MSW upstream fixtures. Frontend tests validate network responses, cancellation, and inert translation text. Deno checks exercise the actual entry-point import graphs with frozen per-function lockfiles. These checks do not prove hosted credentials or deployment bundling.

Node consumers resolve the workspace package via pnpm. Edge handlers use explicit relative `.ts` imports into this package, with `zod` mapped to the same pinned npm version in each function's `deno.json`. Deploy from the complete repository root with the Supabase CLI so the local import graph is bundled; uploading only `index.ts` and `handler.ts` is insufficient.

When changing operations, [update and verify OpenAPI](../../supabase/functions/README.md#change-an-operation). Check compatibility with independently deployed clients before removing a field or route.
