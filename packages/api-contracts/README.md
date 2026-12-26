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

Words inherit chapter and verse identity from their enclosing page. A positive
position completes the `chapter:verse:position` occurrence key. Verse pages
include attributed plain text. Optional grammar and dictionary failures keep the
verified word and translation usable. Search uses opaque continuations and
half-open UTF-16 match ranges over canonical Arabic.

Lane and Mufradāt accept exact root or lemma lookups from
`@scratch-pages/api-contracts/dictionary-lookups`. Continue with the same lookup
and the cursor from the preceding page. Lane returns up to 12 entries and
retains entry IDs and the catalogue revision for partial recovery. Mufradāt
returns up to four articles with Arabic paragraphs, page labels and a pinned
source link. These lookups do not select a contextual sense.

Versioned routes use Problem Details for business errors. The gateway can
return platform errors. Use owned schemas at the HTTP boundary and keep provider
and storage shapes in their adapters. Make compatibility decisions before
removing fields or routes used by independently deployed clients.

Use `@scratch-pages/api-contracts/quran-com-mushaf` for numbered publication
pages, `account-deletion` for versioned intent operations, and `quran-vocabulary`
for learned-word resources. Only Reader v3 and numbered Mushaf are in the
public catalogue. [Edge Function operation catalogue](../../supabase/functions/README.md#openapi-catalogue)

## Verification and deployment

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

Quran v2 was deployed as function version 5 on 2026-10-30, with hello version 3. Live HTTP checks verified the shared-schema deployment, chapters, verse pages, attribution, legacy routes, and request restrictions. The corresponding frontend is published separately through Pages after this change is pushed. See [function release instructions](../../supabase/functions/quran-reader/README.md). No new frontend environment variables are required.
