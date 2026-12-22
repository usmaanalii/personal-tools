# API contracts

`@scratch-pages/api-contracts` owns browser-safe Zod 4 schemas and inferred TypeScript types for the Supabase HTTP APIs. Both frontends and the edge handlers consume it. It contains no provider models, database access, secrets, runtime configuration, or server initialization. Source TypeScript is consumed directly; no build or code generation step is required.

Install from the repository root with `pnpm install`. Import only the relevant subpath:

```ts
import {
  ChaptersResponseSchema,
  VersesRequestSchema,
  VersesResponseSchema,
} from '@scratch-pages/api-contracts/quran-reading'
import {
  SearchRequestSchema,
  SearchResponseSchema,
} from '@scratch-pages/api-contracts/quran-search'
import {
  ApiErrorSchema,
  buildApiErrorResponse,
} from '@scratch-pages/api-contracts/error'
```

## Contracts

`quran-reading` owns the v2 chapter and verse contracts, including word
enrichment and occurrence identity. The Quran Edge Function validates mapped
provider data against these schemas, and Prototype uses the same schemas to
parse the HTTP responses. The provider schemas live in the Edge Function.
Prototype derives its display verse from the shared type and extracts inert
translation text. The `quran` subpath re-exports the reading contracts for
existing imports.

The `quran-word-details` subpath owns the explicit word-field selectors and
the `/v2/word-details` request and response schemas. Use
`WordDetailsResponseSchema` before rendering the returned word, attributed
English gloss and any requested source sections. A missing gloss is a successful
word response with `translation.status: missing`. Each optional dictionary has
its own lookup choices and continuation. Render provider strings as text.
See the [reader API guide](../../supabase/functions/quran-reader/README.md#verse-includes-and-word-details-72)
for selectors, errors and continuation parameters.

The `quran-search` subpath owns the search schemas and inferred types. The
`quran` subpath still re-exports them for existing consumers. A request carries
a non-empty query, Arabic or English mode, and a nullable opaque page token. A
ready response carries attributed text results, a nullable next-page token and
complete, limited or unknown coverage.
An optional `matchingAyahs` counts distinct matching verses under complete
coverage. A result can carry `arabicMatches`, ordered ranges with an inclusive
`start` and exclusive `end` in UTF-16 code units of the canonical `arabic`
string. Consumers render the canonical string as text and ignore invalid ranges.
An unavailable response is distinct from an empty result. The reader calls
the Quran function's `/v2/search` route when configured. Results use Content
API text and translation attribution for the chapters available to the reader.
The page token is the next provider page number, encoded as a string. The Edge
Function uses `SearchQuerySchema` for the URL query, including the 100-character
limit and a default page of 1.

The `quran-coverage` subpath owns the word and root coverage lookup schemas and
types for `/v2/coverage/lookup`. Use it to validate lookup inputs and responses.
The `quran` subpath re-exports these definitions for existing consumers.

Use `quran-lane` for Lane article and pagination contracts and `quran-mufradat`
for Mufradāt article contracts. Both use the same exact root-or-lemma request
schema, which also types queries derived from word grammar. The `quran` subpath
continues to export both dictionaries' schemas and types.

Quran verses may additionally contain `words: QuranWord[]`. Each word has
`chapter`, `verse`, `position` (positive provider position), `arabic`, and nullable
`meaning` and `transliteration`. The occurrence key is `chapter:verse:position`.
The reader, morphology lookup and offline corpus importer use `occurrenceKey`
from the Quran contract to derive this identity.
Only selectable words are included; end markers are excluded. Consumers may
ignore this additive field. Invalid optional word enrichment is discarded while
the base verse remains validated; the reader also checks occurrence chapter and
verse against the requested reading context. Provider models remain backend-only.

### Quran Reader v3

Use the shared schemas at the wire boundary. The [Reader v3 route matrix](../../docs/architecture/edge-function-contracts.md#quran-reader-v3) lists the paths, limits and source statuses.

| Export                            | v3 contract                                                                                                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quran-reading`                   | `ChapterCatalogueSchema` for chapters and `VersePageSchema` for verse pages with attributed translation text. Word identities inherit chapter and verse from their enclosing page. |
| `quran-search`                    | `SearchPageQuerySchema` and `SearchPageResponseSchema` for bounded search results with opaque continuation.                                                                        |
| `quran-coverage`                  | `CoverageLookupRequestSchema` and `CoveragePageResponseSchema` for canonical word occurrences and root coverage.                                                                   |
| `quran-word-details`              | `WordOccurrencePathSchema`, `WordOccurrenceQuerySchema` and `WordOccurrenceResponseSchema` for canonical occurrence and requested dictionary or grammar sections.                  |
| `quran-lane` and `quran-mufradat` | `LaneCollectionSchema` and `MufradatCollectionSchema` for paginated articles with source provenance.                                                                               |
| `error`                           | `ProblemDetailsSchema` for v3 errors.                                                                                                                                              |

### Quran Reader v2 compatibility

- `quran-reading`: GET `/functions/v1/quran-reader/v2/chapters` returns `{ chapters: Chapter[] }`. Chapter fields are `id`, `name`, `arabic`, `meaning`, `verses`, and `place` (`Meccan` or `Medinan`).
- `quran-reading`: GET `/functions/v1/quran-reader/v2/verses?chapter=1&page=1` returns `{ verses: [{ number, arabic, translationHtml }], translationName, nextPage }`. Chapter is 1–114; page is 1–15 and defaults to 1. A page contains 1–20 verses. `nextPage` is the next sequential page or null.
- `error`: `buildApiErrorResponse` writes the validated `{ error: string }` body using the status and headers supplied by the endpoint. Clients can validate incoming JSON with `ApiErrorSchema`. CORS rejection and preflight can have empty bodies. Platform-generated errors are outside this schema.
- `quran-lane`: GET `/functions/v1/quran-reader/v2/dictionary/entries?root=سمو&lemma=ٱسْم` returns `{ entries, entryIds, revision, nextCursor }`. At least one exact root (1–16 characters) or lemma (1–80 characters) is required. Unknown and duplicate query parameters are rejected.

`LaneRequestSchema` and `LaneResponseSchema` own the dictionary contract.
A lookup returns at most 12 distinct entries. A successful `entry` contains its
ID, headword, source root/file, pinned XML URL and structured form/text/sense
blocks with inert text runs, language and emphasis. `entry: null` means a matched
entry temporarily failed to load; other entries remain usable. An empty array
means there is no reviewed match. Transport/index failures use the existing error
schema and status codes. Response IDs must be unique and agree with their entries.
The browser renders strings as text and uses only validated HTTPS source links.
The mapping/index representation remains private to the backend.
Deploy and verify this new backend route before publishing its frontend consumer.

`LanePageRequestSchema` and `LanePageResponseSchema` own the additive
`GET /functions/v1/quran-reader/v2/dictionary/entries` contract.
It returns at most `LANE_PAGE_SIZE` (12) entries, the complete ordered `entryIds`,
a catalogue `revision`, and nullable `nextCursor`.
Continue with the same exact root/lemma and the returned cursor.
The backend rejects invalid, mismatched or stale cursors with 400.
Clients fetch every page and keep successful entries retryable when continuation fails.
The original dictionary route remains compatible with existing browser builds.

`translationHtml` is explicitly untrusted provider markup. The v3 backend extracts inert text and removes script, style and footnote nodes. Attribution and translation selection belong to the backend. Component display models may differ from wire DTOs.

Quran v2 verses may include selectable `words`. Each word carries its chapter,
verse and position, Arabic, nullable meaning and transliteration. Optional
`grammar` is `available` with ordered display segments, `unavailable` for an
unmatched occurrence, or `temporarily_unavailable` for enrichment failures.
Display segments expose kind, Arabic, part of speech, nullable root/lemma and
readable features. Source identifiers and raw corpus features stay backend-only.
Malformed grammar falls back inside the word boundary so meanings survive.
Older v2 responses without grammar remain valid. `VERSES_PER_PAGE` owns the
20-verse page size used by the contract, handler and browser pagination.

Verses can also include an optional `availability` object on each word, with
`corpus`, `lane`, and `mufradat` statuses. Older responses remain valid.
Malformed availability is discarded at the word boundary, preserving grammar
and meaning. See the [status definitions](../../supabase/functions/quran-reader/README.md#word-source-availability-46).

Ordinary Zod objects accept and strip unknown response fields so additive server changes remain compatible. Do not use strict response objects. Removing fields, changing types, requiring new inputs, and expanding exhaustively handled enums require compatibility planning. Keep the legacy Quran routes available until their consumers have migrated; package versions alone do not protect existing browser builds.

Mufradāt uses `MufradatRequestSchema` with the same bounded exact root/lemma
query contract as Lane. `GET /functions/v1/quran-reader/v2/mufradat/entries`
serves `MufradatCompleteResponseSchema`, returning a single matched entry,
all verified entries for multiple matches, or a missing result.
Entry data includes an ID, Arabic headword, full paragraphs, the original raw span,
actual page markers and a pinned source link with line numbers.
Backend read/validation failures use the existing safe JSON error with HTTP 503.
The route is an additive local implementation; deploy it before publishing its client.

`@scratch-pages/api-contracts/dictionary-lookups` derives distinct exact
root/lemma lookups from verified stems. The browser uses these lookups to request
articles, and the Quran function uses them to report index coverage.

`MufradatCompleteResponseSchema` owns the additive
`GET /functions/v1/quran-reader/v2/mufradat/entries` response.
It accepts all original response shapes and adds `multiple` with distinct verified
`entries`. Multiple source-backed results remain readable without selecting a
contextual sense. The inspected catalogue currently has at most two entries per
lookup, so it requires no pagination. The legacy route retains its original
matched/missing/ambiguous contract.

Import Quran.com publication response schemas from `@scratch-pages/api-contracts/quran-com-mushaf`. The previous `quran-mushaf` package subpath is a compatibility alias for the same schemas.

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
