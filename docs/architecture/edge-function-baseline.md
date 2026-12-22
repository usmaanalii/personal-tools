# Edge Function consumer and performance baseline

Source at [`172d52d`](https://github.com/usmaanalii/personal-tools/tree/172d52d9a9f092b7550f009937145aae8d437f6b), checked against `main` on 22 December 2026. GitHub reported successful [Pages](https://github.com/usmaanalii/personal-tools/actions/runs/50920427272) and [Vercel workflows](https://github.com/usmaanalii/personal-tools/actions/runs/50920427404) for that revision. Workflow status gives a release checkpoint. It does not identify the revision in a cached tab or an external caller. The active Supabase inventory reported Reader 18, Mushaf 5, vocabulary learning 6, and account deletion 11. The function versions are observations from the active project and need separate deployment evidence to map them to a source SHA.

## Consumers and field disposition

All operations are under `/functions/v1/`. The GET/POST table records callers found in the reviewed source and the published contract fields to preserve or replace. `P` means Prototype and `N` means Next.js. The hosted results below record traffic at the route level. No action, app build or client identity was inferred from hosted payloads.

| Operation                                                    | Caller and use                                                                                                                                                                          | Field disposition                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET `quran-reader/v2/chapters`                               | P chapter picker and bookmarks, vocabulary Surahs and reading screen, connection demo. N connection check via server GET `/api/supabase`. Public release smoke tests both origin modes. | Both checks display `id,name,meaning,verses`. P picker also displays `arabic,place` and uses ID to open readings and look up bookmarks. Retain all six fields. Map `chapters` to `items`.                                                                                                                                                                                                                                            |
| GET `quran-reader/v2/verses`                                 | P Quran Reader and vocabulary reader via `getVerses`. Reader selection, navigation, bookmark restoration and word highlighting.                                                         | Keep `number,arabic,translationName,nextPage`. Convert `translationHtml` to inert `translation`. Nested word retains `position,arabic,meaning,transliteration` plus requested `grammar` segments and source `availability`. Replace repeated `chapter,verse` on each word with parent context.                                                                                                                                       |
| GET `quran-reader/v2/search`                                 | P search list and reader navigation via `getSearchResults`.                                                                                                                             | Keep status, canonical `chapter,verse`, `chapterName,arabic,arabicMatches,translation,translationName`, coverage and sound `matchingAyahs`. Replace `results,nextPage` with `items,nextCursor`. Provider scores, resource IDs and page numbers have no v3 caller.                                                                                                                                                                    |
| GET `quran-reader/v2/word-details`                           | P vocabulary `getWordGrammar` and library grammar display. #73 owns composed word-study adoption.                                                                                       | Keep validated `word` coordinates and Arabic for identity, transliteration, attributed translation and missing status, `grammar.source,result` and segmented linguistic fields. Preserve documented source statuses, exact dictionary lookups, match basis, revision, cursor and per-entry recovery even where the existing caller requests only grammar. Move coordinates to path, use `include`, map section `entries` to `items`. |
| GET `quran-reader/v2/dictionary/entries`                     | P reader Lane dialog via `getLaneEntries`.                                                                                                                                              | Keep entry IDs for merge and retry, headword, root, XML `file`, source link, labeled blocks and styled runs, match kind/key, revision binding and cursor. Make missing/failed entries explicit. Replace complete `entryIds` only after equivalent recovery is verified.                                                                                                                                                              |
| GET `quran-reader/v2/mufradat/entries`                       | P reader Mufradāt dialog via `getMufradatEntry`.                                                                                                                                        | Preserve status and exact choice, entry ID, headword, paragraphs, page labels and line-linked URL. Translate `startLine,endLine` to provenance supported by the rendered link and preserve any visible source labels through migration. Omit duplicate `raw` text. Replace singular or plural branching with the collection and bounded continuation.                                                                                |
| GET `quran-reader/v2/coverage/lookup`                        | P coverage explorer via `lookupCoverage`.                                                                                                                                               | Preserve `mode,total,nextCursor` for words and `root` for roots. Word `occurrences` become `items`, retaining coordinates, spelling, analysis segment, root, lemma and variant, source states, indexed counts and basis.                                                                                                                                                                                                             |
| POST `prototype-quran-vocabulary-learning`, `library`        | P learned library fetch, grouping, filtering, remove and undo.                                                                                                                          | Keep `identityKey` for grouping and identity, `occurrence` for actions and grammar, `meaning` for display/filter, and `learnedAt` for sort. `items,totalLearned,nextCursor` replace the unbounded list.                                                                                                                                                                                                                              |
| Same POST, `page`                                            | P reading page known-word state.                                                                                                                                                        | Keep `occurrence,status` for batch reconciliation, including unresolved. Replace `results` with `items`.                                                                                                                                                                                                                                                                                                                             |
| Same POST, `learn`                                           | P reader marks occurrence known.                                                                                                                                                        | Preserve canonical `occurrence,learnedAt` and server-resolved identity.                                                                                                                                                                                                                                                                                                                                                              |
| Same POST, `remove`                                          | P library removal and Undo offer.                                                                                                                                                       | Keep the opaque nullable `removalId` and bind it to the user and removal.                                                                                                                                                                                                                                                                                                                                                            |
| Same POST, `undo`                                            | P library rollback/reload logic.                                                                                                                                                        | Preserve `occurrence,learnedAt`, and distinguish a stale receipt via 409.                                                                                                                                                                                                                                                                                                                                                            |
| POST `account-deletion`, `begin`                             | P account dialog, N server deletion service and route.                                                                                                                                  | Existing P sends `app:"playground"`. Keep compatibility and route `prototype`/ `next` in v1. Preserve status and `intent` for callback and session-bound continuation.                                                                                                                                                                                                                                                               |
| Same POST, `verify`                                          | P auth callback and N verification callback.                                                                                                                                            | Consume verified status before showing confirmation. Path owns intent. Keep code in the private JSON request.                                                                                                                                                                                                                                                                                                                        |
| Same POST, `cancel`                                          | P and N cancellation flows.                                                                                                                                                             | Preserve cancelled versus pending based on the HTTP status. Payload echoes of the action or intent are redundant on the new path.                                                                                                                                                                                                                                                                                                    |
| Same POST, `confirm`                                         | P and N final confirmation and sign-out.                                                                                                                                                | Preserve terminal empty 204 and distinguish 202 pending. Preserve active claim, session and replay guards.                                                                                                                                                                                                                                                                                                                           |
| GET `quran-com-mushaf/pages/{page}`                          | P Quran.com Mushaf page source and publication smoke.                                                                                                                                   | Keep numbered lines, ordered glyphs, canonical word references, Arabic and verse-end positions, decorations and `fontSha256`. Verify font agreement before rendering.                                                                                                                                                                                                                                                                |
| GET `quran-reader/chapters`, `quran-reader/verses`           | Historical traffic to the provider JSON passthrough.                                                                                                                                    | Retired in #202. Current consumers use the Reader v3 chapter and numbered verse routes.                                                                                                                                                                                                                                                                                                                                              |
| GET `quran-reader/v2/dictionary`, `quran-reader/v2/mufradat` | Historical single-response lookups.                                                                                                                                                     | Retired in #202. Current consumers use paginated Reader v3 dictionary entries.                                                                                                                                                                                                                                                                                                                                                       |
| GET `quran-com-mushaf/page-1`                                | Historical opening-page endpoint.                                                                                                                                                       | Retired in #202. Hosted readers use `/pages/1`. The local static preview retains its own JSON and font files.                                                                                                                                                                                                                                                                                                                        |

Paths and aliases to check when migrating

- `wordFields` and `include` are v2 aliases for verse and word-detail selectors. The handler also recognizes a `/quran/` slug and short function paths after the gateway strips its prefix. Supabase config disables the old `quran` and `quran-mushaf` deployments. Handler acceptance is distinct from gateway reachability.
- The account app selector accepts `playground` as the Prototype alias. The identity-batch preview and Mushaf refresh are local/tooling or publishing operations. Supabase Auth callbacks, database RPCs and OPTIONS are transport or internal operations with distinct ownership.
- Source evidence is in [the Prototype Quran client](../../apps/prototype/src/features/quran/quran-api.ts), [the Prototype learning client](../../apps/prototype/quran-vocabulary/learning-client.ts), [Prototype auth](../../apps/prototype/src/app/supabase-auth.ts), [the Next.js chapter proxy](../../apps/next-vercel-supabase-app/src/app/api/supabase/route.ts), [the Next.js deletion service](../../apps/next-vercel-supabase-app/src/app/auth/account-deletion/service.ts) and [the Mushaf source](../../apps/prototype/src/features/mushaf/quran-foundation-source.ts). Operations and schemas trace through the [OpenAPI catalogue](../../scripts/api-docs) and [shared contracts](../../packages/api-contracts/src).

## Hosted observation

Aggregate Supabase `function_edge_logs` from 21 December 11:10 UTC through 22 December 11:10 UTC, 2026. Group by a whitelist of documented pathnames, request method and function version, collapse the numbered Mushaf paths, and omit query, body, headers that identify callers, and user identifiers. The following rows use the then-active version of each function and exclude preflights. Byte counts use the recorded response content-length. Latency uses `execution_time_ms`, includes all statuses on the route and cannot separate worker cold starts. Sampled requests can include release smoke or repeated clients.

| Route                                      | Version | Requests (200) | Median bytes |    p50 / p95 ms |
| ------------------------------------------ | ------: | -------------: | -----------: | --------------: |
| Reader v2 chapters                         |      18 |        88 (86) |        4,133 |  343 / 1,597.10 |
| Reader v2 verses                           |      18 |        13 (11) |        3,136 |    147 / 248.40 |
| Reader v2 search                           |      18 |          8 (8) |        5,713 |  617 / 1,179.50 |
| Reader v2 word details                     |      18 |        12 (12) |          434 | 317.50 / 393.75 |
| Reader Lane entries                        |      18 |          2 (2) |        8,814 |      42 / 46.50 |
| Reader Mufradāt entries                    |      18 |          2 (2) |        2,037 |         30 / 39 |
| Reader coverage                            |      18 |          2 (2) |          123 | 421.50 / 458.85 |
| Reader legacy chapters                     |      18 |          2 (2) |        6,750 | 174.50 / 273.95 |
| Reader legacy verses                       |      18 |          2 (2) |          953 | 218.50 / 256.75 |
| Mushaf numbered page                       |       5 |        49 (49) |        1,413 |  491 / 1,093.20 |
| Vocabulary learning POST, combined actions |       6 |        46 (44) |          508 |  731 / 1,418.50 |

No matching legacy Lane, legacy Mufradāt, first-page Mushaf or deletion POST records appeared in this window. Deletion v11 recorded 14 OPTIONS requests. These counts cannot establish retirement readiness, unique consumers, upstream calls, end-to-end latency or hosted memory. The dominant v2 chapter request also had 37 preflights in the sampled v18 traffic. Use one route GET per logical chapter or verse page, one for each explicit search/coverage continuation, and one required-detail request per selected word. Existing standalone dictionary and private status/library requests add calls only when used. #141 owns full dictionary occupancy. Its recorded worker version is from that investigation, so use its matching deployment and asset revision when comparing memory.

## Reproducible fixture measurements

Run the [existing Quran reader benchmark commands](../../scripts/quran/README.md) with the pinned Lane archive and synthetic provider workload from `172d52d`. On macOS arm64, measure one first handler request and 40 warm requests per path. Every row uses a fresh handler. Later rows reuse the process. Deno 2.9.6 on the baseline revision produced:

| Workload                       |  Bytes | First / p50 / p95 ms | App requests and downstream calls                 |
| ------------------------------ | -----: | -------------------: | ------------------------------------------------- |
| One-word v2 verse              |    255 |   9.31 / 0.08 / 0.49 | 41 requests, 1 token + 41 content calls           |
| Synthetic 128-word v2 verse    | 14,377 |   0.91 / 0.41 / 0.69 | 41 requests, 1 token + 41 content calls           |
| Lane compatibility read of سمو | 37,016 |  11.73 / 0.32 / 0.60 | 41 requests, four asset reads, zero network calls |

For a local memory observation, run the same harness from the baseline checkout with:

```sh
fixture_dir=$(mktemp -d)/lane
python3 apps/prototype/scripts/lane-data/import.py --output "$fixture_dir"
/usr/bin/time -l deno run --frozen --no-prompt --allow-read="$PWD,$fixture_dir" \
  --config supabase/functions/quran-reader/deno.json \
  scripts/quran/measure-baseline.mts "$PWD" "$fixture_dir" 40
```

Peak process RSS was 80,445,440 bytes for the baseline and 82,575,360 bytes in a working-tree run. The three fixture response digests and downstream call counts matched. These runs measure a process with a partial Lane cache and exclude hosted workers. Required-only word details, measured with the existing Node 22.22.3 harness, returned 197 and 201 bytes for four and 128 provider words. Each workload made 41 requests, one token call, 41 content calls and zero optional reads. Initial/p50/p95 milliseconds were 25.66/0.145/0.811 and 0.61/0.477/1.232 respectively.

A chapter fixture with sequential IDs 1–114, seven verses each, `makkah` as the provider place, Arabic `اسم`, English name `Fixture name <id>` and meaning `Fixture translation` returned 12,908 bytes through v2 and 12,905 through v3. Each new process made one token and 41 content calls in 41 requests. Node 24.22.3 first (including import), warm p50 and warm p95 were 139.71/0.440/0.926 ms for v2 and 138.81/0.517/0.982 ms for v3. The three-byte difference comes from the collection field name. Both responses retained all six item fields.

`deno bundle --frozen --minify --config supabase/functions/quran-reader/deno.json supabase/functions/quran-reader/index.ts --output <temporary-file>` produced 491,330 bytes at the baseline and 492,451 bytes with the reference route. This measures bundled JavaScript, excluding deployment assets and infrastructure. The existing 20-verse and 25-occurrence limits and bounded dictionary pages provide a starting point for comparison. The fixture results do not justify a production latency or cache freshness target.

## Reader cutover comparison

Deno 2.9.6 on macOS arm64 ran the two verse fixtures from
`scripts/quran/measure-baseline.mts` at `172d52d` and `1bbeae7`. For both
revisions, omit the legacy Lane route from the harness. For `1bbeae7`, replace
the two v2 request paths with `v3/chapters/1/verses?page=1&include=words`
and `v3/chapters/2/verses?page=15&include=words`. Keep the same synthetic
provider responses and invocation above. Use a fresh handler per route for
one initial request and 40 warm requests.

| Verse fixture | Body bytes v2 → v3 |  Initial / warm p50 / warm p95 v2 → v3 (ms) |
| ------------- | -----------------: | ------------------------------------------: |
| One word      |          255 → 240 | 6.19 / 0.073 / 0.271 → 8.37 / 0.115 / 0.348 |
| 128 words     |    14,377 → 11,312 | 0.76 / 0.381 / 0.660 → 0.96 / 0.412 / 0.791 |

Each workload made 41 handler requests, one token fetch and 41 content
fetches, with no dictionary reads. V3 removes repeated occurrence fields
from word objects. Local timings increased in this run. Peak process RSS
increased from 72,941,568 to 81,379,328 bytes across the two fixtures. The
frozen minified Reader JavaScript bundle increased from 491,330 to 672,132
bytes. The v3 contracts and translation HTML parser contributed to bundle
growth in the [#198 measurements](https://github.com/usmaanalii/personal-tools/issues/198#issuecomment-7950064401).

The #203 retirement candidate returned identical v3 bodies and call counts.
Its frozen minified Reader bundle was 669,230 bytes and peak process RSS was
80,773,120 bytes in one run. Its initial/p50/p95 times were
19.79/0.110/0.489 ms for the one-word page and 1.02/0.526/2.336 ms for
the 128-word page. These single-run timings varied between executions.
The required-only word fixture returned 197 and 201 bytes for the short and
long verse with zero optional reads. The [enriched word fixture](../../scripts/quran/README.md)
returned 25,824 bytes with one token fetch, 41 content requests, 41 morphology
reads and six unique asset reads over 41 handler requests.

The fixture run excludes the hosted gateway, network and full dictionary
cache. Hosted cold-start latency, provider request counts, worker peak memory
and complete deployment package size remain unmeasured here. Track full
dictionary cache occupancy in [#141](https://github.com/usmaanalii/personal-tools/issues/141).

## Routing trial

Compare two disposable handlers for a synthetic `GET /functions/v1/quran-reader/v3/chapters/2/verses?page=2`. Both validate chapter 1–114 and page 1–15, reject duplicate and unknown queries, provide safe Problem Details, emit deterministic OpenAPI 3.1 and return the same single-verse payload. No provider or network runs in the measurement. Alternating fresh Node and Deno processes record import plus first response, then p50/p95 of 1,000 in-process successful responses including body reads. esbuild is used by Deno's bundler. Neither framework result measures Supabase cold starts.

| Implementation                         | Node first / warm p50 / warm p95, ms | Deno first / warm p50 / warm p95, ms | Frozen Deno bundle |
| -------------------------------------- | ------------------------------------ | ------------------------------------ | -----------------: |
| Native and zod-openapi 6.0.3           | 41–74 / 0.025–0.027 / 0.035–0.043    | 17–52 / 0.014–0.015 / 0.027–0.036    |          474,427 B |
| Hono 5.0.4 and @hono/zod-openapi 1.6.4 | 80–103 / 0.034–0.036 / 0.054–0.069   | 51–89 / 0.018–0.020 / 0.036–0.039    |          512,841 B |

Both variants use Zod 4.6.7 and passed Node 22.22.3 fixture assertions and Deno 2.9.6 frozen import checks and minified bundles. Deno's advisory audit returned no known vulnerabilities for the trial lock on 22 December 2026. Node post-workload RSS ranged from 80.2–80.7 MB for native and 92.4–93.0 MB for Hono. Deno post-workload RSS varied from 68.8–97.9 MB for native and 87.3–90.1 MB for Hono. The runtime samples do not establish a memory budget. The frozen Deno trial used age-eligible pins to keep the default minimum dependency age. An earlier Node run used Hono 5.0.5 and @hono/zod-openapi 1.6.5.

Hono ties path params, query validation and OpenAPI together through `OpenAPIHono`. The trial still needed explicit middleware for strict duplicate/unknown query checks and a validation hook for Problem Details. Native routing uses a small path match, shared Zod schemas and the existing generator. A switch would add `hono`, `@hono/zod-openapi`, `@hono/zod-validator`, `@asteasolutions/zod-to-openapi`, `openapi3-ts` (MIT) and `yaml` (ISC) to the runtime graph of the spike. That adds dependency and advisory ownership. The reference needs no additional framework or generator. [Hono documentation](https://hono.dev/examples/zod-openapi) · [Supabase routing](https://supabase.com/docs/guides/functions/routing) · [Supabase limits](https://supabase.com/docs/guides/functions/limits)

## Learned vocabulary retrieval

The comparison uses the previous ordinal collection client at
`a275860ea83d72da0cd5b290428b683f4a96b585` and the search mode of the same
route. The local Supabase Auth and PostgREST stack used PostgreSQL 17.12.
Fixture accounts held 50, 500 or 5,000 active identities with distinct
occurrences. The three sizes used the same generated sequence, taking the
first 50, 500 or 5,000 records. The fixture had timestamp ties every three
words, the word “mercy” every eight, two roots every nine, and temporarily
unavailable annotations every seven.

Each measurement starts with the first request needed to display the view.
The previous browser reads all 50-word pages before displaying the library.
The search client requests the first 50 results. The table shows warm local
HTTP response bytes before compression and elapsed time for one run per view.
The previous root request count follows from the client issuing one grammar
request per learned word after its library requests. The old timing and byte
columns exclude those grammar calls.

| Learned | Prior library requests | Prior bytes | Prior ms | Recent bytes / ms | Root groups bytes / ms | English, chapter, grammar and root filter bytes / ms |
| ------: | ---------------------: | ----------: | -------: | ----------------: | ---------------------: | ---------------------------------------------------: |
|      50 |                      1 |       5,895 |      9.4 |      5,944 / 11.2 |           9,756 / 18.5 |                                           316 / 13.8 |
|     500 |                     10 |      61,532 |    117.4 |      6,148 / 14.4 |           9,963 / 16.2 |                                         3,052 / 15.1 |
|   5,000 |                    100 |     636,310 |  1,053.6 |      6,150 / 19.7 |          10,040 / 35.5 |                                         6,013 / 33.2 |

Each new view used one library request, one search RPC and zero runtime
grammar HTTP or private meaning-object reads. The previous client read the
private meaning fixture once per fetched page and would issue 50, 500 and
5,000 grammar requests for the respective root workloads.

At 5,000 words, warm `EXPLAIN (ANALYZE, BUFFERS)` touched 108 shared buffers
in 1.6 ms for one prior ordinal RPC, 379 in 8.4 ms for recent search, and
15,331 in 24.4 ms for root grouping. Recent search resolves meanings for the
page and its lookahead. Exact totals and chapter options still require each
owner's active rows. Root grouping also resolves and counts all matching
memberships. The 50- and 500-word grouped RPCs returned around 11 KB including
one lookahead row. The 5,000-word grouped RPC stayed in the same range.
These fixtures establish payload and request bounds. Hosted latency and
performance under concurrent workloads still require measurement.

PostgreSQL Arabic order matched the previous JavaScript Arabic sort across all
18,262 distinct identities from the pinned QUL and Corpus imports. The
characterisation covers Arabic vowels, English case, tied timestamps,
secondary roots, and missing and temporarily unavailable annotations.
