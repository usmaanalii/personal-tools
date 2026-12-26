# Quran reader function

See [Edge Function releases](../../../.github/workflows/README.md#edge-function-releases) for the current release procedure.

The Pages client and release workflow use `quran-reader`. Its entry point and
generated assets are in this directory. The retired `quran` deployment target
is disabled in the Supabase configuration. The handler still accepts the
retired path prefix for rollback. Supabase routes public requests through the
active `quran-reader` slug.

Read-only bridge between Prototype and the current Quran Foundation Content and Search APIs. It uses native fetch and the documented OAuth2 Client Credentials flow; no database, service-role client, or user login is needed. The official SDK 3.15.1 was evaluated: its token cache handles early renewal but its Content path lacks in-flight token coordination and a 401 retry. The Quran Foundation adapter implements the documented lifecycle directly.

## Build and test Reader independently

Run these commands from the repository root with Node 24, pnpm, Python 3.12
and unzip. They use the root OpenAPI tooling, the shared contracts and the
Edge Functions workspace. They need no frontend installation or session.

```sh
pnpm install --frozen-lockfile --filter personal-tools --filter edge-functions...
pnpm --filter edge-functions test quran-reader
pnpm --filter edge-functions reader:assets
```

The release command builds morphology, Lane, Mufradāt and coverage from
[pinned inputs](assets/data/). For an individual bundle use
`pnpm --filter edge-functions` with `quran:backend`, `lane:data`,
`mufradat:data` or `coverage:data`. Keep the publication check enabled
for releases. Only the generated files listed in `supabase/config.toml`
belong in the deployed static assets. Prototype generates browser notices
separately during its build.

## Configuration

Set these in Supabase Dashboard → Edge Functions → Secrets:

| Variable                      | Value                                                                    |
| ----------------------------- | ------------------------------------------------------------------------ |
| `QF_PRELIVE_CLIENT_ID`        | Pre-live backend/server client ID                                        |
| `QF_PRELIVE_CLIENT_SECRET`    | Matching pre-live secret                                                 |
| `QF_PRODUCTION_CLIENT_ID`     | Production backend/server client ID                                      |
| `QF_PRODUCTION_CLIENT_SECRET` | Matching production secret                                               |
| `QF_ENV`                      | `prelive` (default) or `production`                                      |
| `QF_ALLOWED_ORIGINS`          | Optional comma-separated origins; default `https://usmaanalii.github.io` |

Local template: `../.env.example`; copy to the gitignored `../.env`. The old `QF_CLIENT_ID` and `QF_CLIENT_SECRET` names remain a pre-live fallback during migration. Do not commit credentials, print them in logs, or paste them into chat. Store client secrets in a password manager. Pre-live only contains chapters 1 and 2. Rotate a compromised secret in Quran Foundation, replace the corresponding Supabase secret, and redeploy to replace instances holding the old token.

## Production access

New Quran Foundation apps start in **pre-live**, a testing environment containing only Al-Fatihah (1) and Al-Baqarah (2). The full Quran requires approved production Content API access. This is the provider's access policy; it is not a restriction imposed by Supabase or this reader. The provider's [official quickstart](https://api-docs.quran.foundation/docs/quickstart/) documents the limitation but does not explain the reason for it. Our live checks confirmed that the configured pre-live credentials return exactly those two chapters.

To enable the complete Quran:

1. Open the existing Backend/server app in the [Quran Foundation Developer Console](https://api-docs.quran.foundation/request-access/) and request production `content` permission.
2. In Supabase Dashboard → Edge Functions → Secrets, add both environment-specific pairs once. Set `QF_PRELIVE_CLIENT_ID`, `QF_PRELIVE_CLIENT_SECRET`, `QF_PRODUCTION_CLIENT_ID`, and `QF_PRODUCTION_CLIENT_SECRET` to their matching credentials. Keep values in the dashboard or password manager. Never put production credentials in a local `.env`, source control, logs, or chat.
3. Keep `QF_ENV=prelive` until production access is approved. Use the procedure below for the first switch and each later switch.

The function requests the English translation by M.A.S. Abdel Haleem (resource 85) in both environments and returns its attribution to the reader. Quran Foundation removed The Clear Quran (resource 131). The pre-live environment remains limited to two chapters. [Quran Foundation API updates](https://api-docs.quran.foundation/docs/updates/)

### Switch environments and roll back to pre-live

1. Confirm the stored-pair version of the function is deployed and the backend release workflow is idle.
2. In the reader project’s **Edge Functions → Secrets**, change only `QF_ENV`. Set it to `production` to go live or `prelive` to roll back. Both credential pairs stay in place.
3. Run `gh workflow run deploy-pages.yml --ref main -f force_backend=true` and check the backend job summary. The workflow prepares the four static bundles and verifies the hosted release. An identical bundle can retain its version, so also check the live catalogue to confirm the active credentials.
4. Open the deployed reader and verify the selected environment:

   | Target     | What to check                                                                                                                                                               |
   | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | Production | The catalogue lists 114 chapters. Open chapter 3, check that verses load with word details, and confirm the translation is attributed to M.A.S. Abdel Haleem (resource 85). |
   | Pre-live   | The catalogue lists only chapters 1 and 2. Open Al-Fatihah and confirm the translation is attributed to M.A.S. Abdel Haleem (resource 85).                                  |

If the production check fails, repeat steps 2–4 with `prelive`.

### Troubleshooting

- `503` with “Quran content is not configured yet” means an ID or secret is empty, or `QF_ENV` is not exactly `prelive` or `production`.
- A generic `502` can follow a token, content request or response validation failure. If chapters load but verses fail, check that the selected translation is still listed in Quran Foundation's translation catalogue and appears in the verse response. For failures across routes, check the credential pair, Content API permission and provider availability.
- A production response with only chapters 1 and 2 can indicate production permission has not been granted to the selected app, or the production credentials were not installed. Check access in the Quran Foundation Developer Console.
- After changing secrets, redeploy `quran-reader` so running instances reload configuration and discard cached tokens. Never diagnose by printing secret values or token responses.

## Compose Reader sources

For a server-side prototype, import `createReaderHandler` from `edge-functions/quran-reader/reader-http`. Supply an origin list and the [content reads](reader-content.ts) or [dictionary pages](dictionary-pages.ts) you need. Create the handler once per worker.

```ts
const catalogue = createReaderHandler({ origins, readChapters })
const explorer = createReaderHandler({
  origins,
  readWord,
  readMorphology,
  lane: { page: readLanePage },
})
```

The explorer can serve Lane directly and include it on a word request. A word reader receives only the chapter, verse, position and cancellation signal. Supply verified Quran Foundation content because the v3 response identifies that source. The word operation checks the returned coordinates and any requested Arabic spelling before enrichment.

Choose `{ loadIndex }` for availability on verse pages, `{ page }` for articles or both for the full reader. Without an index, availability is `unknown`. A failed index read yields `temporarily_unavailable`. Coverage uses the separate `lookupCoverage` operation.

Omitting a required source leaves its route in place and returns 503. Search retains its `200` response with `status: "unavailable"` when omitted. Every configuration uses the same caller rules.

## API contract

The deployed entry point `index.ts` loads the environment and bundled readers. `handler.ts` connects them to the Quran Foundation adapter and the shared HTTP handler. The adapter owns provider hosts, OAuth token state, retries and response acquisition. Its private `provider.ts` and `search.ts` code maps provider responses to the owned schemas in `packages/api-contracts`.

Deploy `quran-reader` to the existing `scratch-pages-hello-world` project from the complete repository root using the Supabase CLI so it bundles all relative imports. Keep the function-specific `deno.json` and `deno.lock`. This public reading endpoint uses `verify_jwt=false` to allow visitors without user sessions. Do not reuse that setting for private data endpoints. The browser's public `apikey` header does not authenticate callers.

- `GET /functions/v1/quran-reader/v3/chapters` returns chapter metadata and also accepts server requests without an Origin.
- `GET /functions/v1/quran-reader/v3/chapters/{chapter}/verses?page=1` returns up to 20 verses with Uthmani text and translation 85 (M.A.S. Abdel Haleem).
- `OPTIONS`: CORS preflight for allowed browser origins.
- Unknown routes, unknown or duplicate parameters, and out-of-range inputs return 400. Other methods on supported routes return 405. Origin rejection returns 403. Missing or invalid server configuration returns 503. Upstream failures return a generic 502 or 429.

Verse pages and search hydration reject a provider `verse_key` that contradicts the requested chapter and verse. A page also rejects conflicting `current_page` metadata. Both fields are optional. Every verse source must return verses within the requested 20-verse range and either the following page number or `null`. A conflict returns 502. If optional words refer to another chapter or verse, the reader keeps the verse text and drops that verse’s word list before enrichment.

The chapter catalogue uses one request deadline across the token wait, content read and any token renewal. Cancelling a catalogue read leaves token acquisition available to other callers. Coverage readers can also cancel independently. Shared coverage and dictionary index loads expire after eight seconds. Verse and coverage requests wait at most 200 ms for optional dictionary hints.

Responses are `no-store`; chapter and verse content are not cached. Access tokens remain server-side, are reused within a warm function instance, and are re-requested 30 seconds before expiry. Concurrent token acquisition shares one promise. A content 401 invalidates that token and retries once; a repeated failure is surfaced safely. Environments have separate function configurations and token state.

`dictionary-http.ts` owns the Lane and Mufradāt article collections. It validates queries and responses, applies the article deadline and maps source failures. `reader-http.ts` applies CORS, method, query and rate-limit checks. The handler and OpenAPI generator share the Origin rule in [routes.ts](routes.ts). The bundled readers own lookups, pagination and caching.

When a dictionary file read cannot be aborted, use `waitForSource` with the request
signal so cancellation or the deadline ends the caller’s wait. For regression
coverage, stall the read and verify that Lane returns 503 or Mufradāt reports a
temporarily unavailable page before releasing it.

## Search integration (#67)

`GET /functions/v1/quran-reader/v3/search?query=mercy&language=english` accepts a
bounded Arabic or English query and an optional opaque cursor.
`handler.ts` handles routing, duplicate parameters and the shared request budget.
`search.ts` builds provider requests and maps the results to the shared contract.
The function requests a separate OAuth2 `search` token, sends `x-auth-token` and
`x-client-id` to the Search API, and keeps the existing `content` token for
verse lookups. Both scopes have separate in-memory caches, early renewal and
one retry after a 401. English search uses advanced mode. Arabic search uses
Quran-only quick mode with both provider page limits set to 20, and maps the
spelling `ضيزا` to `ضيزى`. The function uses the current Content chapter
catalogue to validate verse references and supply chapter names. It loads the
Uthmani text and attributed translation from the Content API for each readable
match.

A page uses one Search request, one chapter catalogue request and one Content
request per readable match, excluding OAuth and retries. Search supplies ranked
references and pagination. The catalogue supplies chapter names and the
coverage available to the configured Content credentials. The verse lookup
supplies canonical text and identifies translation resource 85. Sampled Search
snippets lacked a translation resource ID.
[Search API](https://api-docs.quran.foundation/docs/search_apis_versioned/1.0.0/search-controller-search/)

In the production comparison for issue #97, the Content range endpoint returned
the same verse identities, Uthmani text and resource 85 translations as
individual lookups on the sampled pages. Batching consecutive matches saved zero
or one request per page. Grouping matches within the same chapter up to four
verse positions apart saved more requests on two pages. Median latency varied by query. The function keeps
individual lookups because range batching would add grouping and response
validation, and fetch ayat outside the search results when there are gaps.
[Content range API](https://api-docs.quran.foundation/docs/content_apis_versioned/4.0.0/verses-by-range/)
[Issue #97](https://github.com/usmaanalii/personal-tools/issues/97)

| First-page query | Current requests | Range requests | Ayat fetched, current / range | Median ms, current / range |
| ---------------- | ---------------: | -------------: | ----------------------------: | -------------------------: |
| العالمين         |               22 |             22 |                       20 / 20 |                  804 / 947 |
| mercy            |               22 |             18 |                       20 / 25 |                  979 / 882 |
| الرحمن           |               22 |             16 |                       20 / 28 |                  920 / 861 |

Each median uses three paired runs through direct HTTPS from the same Mac,
with tokens already acquired and Content requests sent in parallel. These
timings exclude Edge Function overhead. The rare-word query `ضيزى` used three
requests with either strategy because its page contained one match.

The response reports `complete` coverage when the Content catalogue contains
all 114 chapters and `limited` coverage for a partial catalogue. Pre-live
contains chapters 1 and 2. An upstream results page with no readable matches
can still include a next page. The provider determines matching and Arabic
normalisation apart from the spelling mapping above. The selected `language`
describes the reader query.

The function exposes `matchingAyahs` only for Quran-only Arabic search with
complete Content coverage and a provider total consistent with the readable
ayahs and pagination on the current page. Duplicate or non-ayah records are
filtered on each page. Provider pagination supplies the order across pages.

For Arabic matches, the function checks that the plain Search text and the
Search name with its `<em>` markers removed both match the canonical Content
text. Valid markers become ranges over the canonical text. A marker that cuts
through a word or fails validation leaves the ayah unmarked. This uses the
existing Search and Content requests.

Production requires the app's approved Search permission. After release,
verify that an English and an Arabic text search each return a result outside
chapters 1 and 2, and open a result in the reader. [Quran Foundation quickstart](https://api-docs.quran.foundation/docs/quickstart/)

Search failures return a generic 502, or 429 for upstream
throttling. Malformed requests return 400. The existing per-instance request
budget also applies to Search.

Function version 16 was deployed on 2026-11-14 with `QF_ENV=prelive` unchanged.
Hosted checks returned two Content chapters, 11 permitted English results for
`mercy`, three Arabic results for `الرحمن`, and attributed translation from
M.A.S. Abdel Haleem. The first English page offered page 2; page 2 had no
permitted verses but offered page 3. The Pages build publishes separately after
the approved push. Confirm a result opens the exact verse and run the
deployment smoke suite after publication.

## Security and operational limits

Fixed HTTPS upstream hosts and allowlisted operations prevent arbitrary URL forwarding. Secrets/tokens stay in server memory and outbound auth headers; no upstream error bodies or auth headers are returned or logged. Requests reject redirects. Owned verse pages share an 8-second request deadline. Shared token acquisition and upstream calls for other routes have an 8-second timeout per fetch. The frontend validates response shapes and renders translation content as inert text rather than injecting HTML.

CORS only controls which browser origins may read responses. Non-browser callers can supply an allowed Origin.

Each warm function instance admits up to 60 attempts per minute. When the handler serves chapters or verses, all other routes together can use at most 58. This leaves room to open the chapter catalogue and a verse page after a dictionary or search burst. Either reading route can use both slots. Handlers without reading routes retain the full 60. See the [local isolation benchmark](../../../scripts/quran/README.md#reader-v3-isolation).

The counters reset together at the next window or when the instance restarts. Shared token requests reduce duplicate authentication only inside one instance. Review project usage and upstream quotas before broader public rollout. Use a distributed limiter if observed traffic or provider limits require one.

Before running a cache saturation benchmark, calculate the minimum requests needed to fill the cache from the pinned data. Check that those requests fit within one worker’s rate limit and lifetime. If the target is unreachable, report the occupancy the worker reached and label the memory measurements as partial-cache results.

No tables or database privileges are introduced. If private bookmarks or progress are added later, they need separate user authorization and RLS policies.

## Quran Reader v3

The Prototype reader, vocabulary and coverage explorer use the [v3 shared contracts](../../../docs/architecture/edge-function-contracts.md#quran-reader-v3). The Next.js connection check reads the chapter catalogue from v3 and keeps its existing application response.

A verse page carries plain translation text from Quran Foundation. Words use their enclosing chapter and verse for identity. An optional include list controls words, grammar and source availability. Reading uses dictionary indexes for availability. Article loading starts on demand.

Search continues with a cursor bound to the normalized query and language. The provider does not supply a dataset revision, so the search cursor is versioned by its format. Coverage and dictionary continuations use the pinned index revision. Composed word continuations also bind to the canonical occurrence, source and selected lookup.

Lane pages keep the ordered entry IDs and revision needed to recover from a failed continuation. Mufradāt pages keep Arabic paragraphs, page labels and pinned source links. The approved public OpenAPI catalogue documents all seven v3 operations.

Reader v2 and the earlier provider-shaped routes are retired in [#203](https://github.com/usmaanalii/personal-tools/issues/203) and [#202](https://github.com/usmaanalii/personal-tools/issues/202). The [route matrix](../../../docs/architecture/edge-function-contracts.md#quran-reader-v3) maps those paths to their replacements.

## Verse includes and word details (#72)

`GET /v3/chapters/1/verses?page=1` returns the verse page. The optional
comma-separated `include` accepts `words`, `grammar`, `lane`, and `mufradat`.
Duplicate parameters, repeated selectors, empty lists, and unknown selectors
return 400. All selectors return words. `grammar` exposes Corpus segments.
`lane` and `mufradat` request their respective availability indexes and
use Corpus internally to find lookup keys. Unrequested dictionary availability
can be unknown or already determined by the Corpus result. `include=words`
skips all optional sources.

`GET /v3/chapters/1/verses/1/words/1` resolves one word using
Quran Foundation's verse-by-key operation. Supply optional `arabic` when
checking an expected spelling. The API compares NFC spelling exactly when
provided. The verse key, verse number and sequential one-based word positions
are checked, and end markers are excluded. A nonexistent or mismatched
occurrence returns 404. A malformed required provider response or timeout
returns 502, and upstream throttling returns 429. A valid word with no English
gloss returns 200 with `translation.status: missing`. Render provider strings
as text. The Foundation gloss has separate attribution from the chapter
translation. A different Mushaf edition needs its own alignment evidence
before displaying a Foundation gloss. This operation does not use the QUL
translation export.

Word details requests only required content by default. To opt in, use
`include=grammar,lane,mufradat` or a subset. Grammar retains the Corpus status
and segments. Each dictionary returns its own outcome, provenance, and
the ordered list of distinct lookup keys derived from the verified morphology.
Each response shows one lookup per requested dictionary, defaulting to index
zero. Use `laneLookup` or `mufradatLookup` to select another zero-based index.
The selected lookup preserves source lemma-before-root precedence. Multiple
matches are reported as ambiguous, with all candidates reachable through
paging. Lane returns up to 12 entries per page and Mufradāt up to four.
Use each section's `nextCursor` as `laneCursor` or `mufradatCursor` with
the same source and lookup. The source validates the cursor against its
revision and exact lookup. Stale, mismatched or invalid continuations
return 400. If an optional source fails, its section reports
`temporarily_unavailable` and the word and other sections remain usable. When no verified Corpus analysis is available,
dictionary sections report `unknown` because no lookup could be made.

The handler owns route validation, CORS and the shared request budget.
The Foundation adapter owns token acquisition, the 401 retry and the single
direct content read. The word composer shares one morphology read per request
and runs requested dictionaries in parallel, each with a 500 ms deadline inside
the total request deadline. Existing source readers own their caches. Word
details use `Cache-Control: no-store` and keep no gloss snapshots. Extend the
allowlist and response schema deliberately for a new source, then add the
source-specific operation, provenance and outcomes. Keep source logic out of
HTTP routing and preserve omitted selector behavior.

Run `pnpm test:functions` and the Deno checks before release. The fixture suite
checks verse selection, short and long direct reads, missing and malformed
glosses, stale or invalid continuation inputs, cancellation and optional source
failures. The required-only request uses one content call, zero local optional
reads and a shared OAuth cache. The chapter latency and payload baseline below
applies to the existing verse route. Measure the new operation cold and warm
in the deployed environment before setting its latency budget, with separate
translation-only and dictionary cases.

Deploy the backend first. Verify a short verse and first, middle and last
words of a long verse against available provider content, omitted verse
selectors, independent dictionary paging, CORS and
`no-store` with the normal gateway. Publish a consumer only after verifying
these calls. Roll back a consuming frontend before restoring the previous
Edge Function version.

## Word data addition (#18)

Version 6, deployed 2026-11-01: v2 verse requests add `words=true`,
`word_fields=text_uthmani`, and `language=en` to the existing chapter operation.
Translation selection (85/131), authentication, token coordination, timeout,
retry, origin/request restrictions and legacy upstream requests are unchanged.

The provider adapter validates word text, type, position and annotations and
publishes optional application-owned words with chapter/verse/position identity,
Arabic, nullable English meaning and nullable transliteration. Records are
ordered by provider position. Duplicate/missing positions, invalid text and
unknown character types discard enrichment for that verse, preserving the whole
verse. End markers are excluded; absent annotations produce null. English glosses
are accepted only when their language is English. Source credit is Quran
Foundation word data, independent of full-verse translation attribution.

Backend tests in `tests/verse-words.test.ts` cover request selectors,
mapping, invalid/missing enrichment and legacy compatibility. Frontend fixtures
prove display behaviour separately. Live HTTP checks on 2026-11-01 using current
credentials verified 29 words across all 7 Al-Fatihah verses, 230 words on
Al-Baqarah page 1, 370 on page 2 and 279 on page 15 (6 verses). Every sampled
verse had sequential occurrence positions, Arabic, English glosses and
transliteration. Translation 85, legacy responses, CORS/preflight, invalid input
and disallowed origins also passed. These samples do not establish full-Quran
coverage; the catalogue still contains only chapters 1 and 2 in pre-live.

For future releases, deploy the complete compatible backend first. Using the existing
credentials, check Reader v3 Al-Fatihah page 1 and Al-Baqarah pages 1, 2 and 15 for real
words, positions, English glosses, transliteration, non-selectable end markers and
translation attribution. Verify legacy responses, CORS and invalid-input
rejection. If enrichment is absent, inspect the actual provider schema before
publishing the frontend; do not count whole-verse fallback as a word-data pass.
Then publish the approved frontend commit/push and verify the live reader. No credential
or environment change is required for this pre-live slice.

References: [Word fields](https://api-docs.quran.foundation/docs/api/field-reference/),
[Chapter operation](https://api-docs.quran.com/docs/content_apis_versioned/4.0.0/verses-by-chapter-number/),
[Native dialog](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog).

## Grammar enrichment (#19, local implementation)

`verse-composition.ts` owns the verse page enrichment deadline. Its budget covers
Quran Foundation, morphology and both dictionary indexes. If the deadline expires
before the required page is ready, the handler returns the existing `502`
response. If only an optional source is still pending, the page is returned with
that source marked temporarily unavailable. Morphology and dictionary
availability checks each have a 200 ms budget.

Client cancellation aborts the verse fetch and stops that request waiting for
morphology, dictionary indexes or a token. Other requests can still use the
shared token or index load.

V2 verse pages automatically receive optional grammar outcomes beside word
meanings. `morphology.ts` matches chapter, verse, position and Arabic text against
the pinned corpus. Only NFC and presentation-tatweel removal are permitted.
Missing or mismatched occurrences return `unavailable`. Read, checksum, schema
and deadline failures return `temporarily_unavailable` while retaining verses
and meanings. Legacy routes are unchanged.

`bundled-morphology.ts` reads one gzip chapter per verse-page request. It checks
compressed and decoded hashes and sizes before source validation. Decoded data
is bounded to its manifest size, with a 3 MB maximum. No chapter cache, database,
Storage bucket or browser corpus is needed. Public segments omit source IDs,
forms and raw annotation tokens.

Enrichment has a provisional 200 ms added-work budget after verse mapping.
Cancellation reaches decompression. Timers cannot interrupt synchronous parsing,
so elapsed time is also checked before validation and after matching. A late
result falls back to temporary unavailability. This budget is not a hosted SLO.

Generate the complete local package from the repository root:

```sh
pnpm --filter edge-functions quran:backend
```

The output is gitignored `supabase/functions/quran-reader/data/`. Its manifest records
gzip hashes, decoded sizes, pinned provenance, reference identity and preview
status. `supabase/config.toml` includes the explicit nested gzip glob and notices
for bundling. Use `pnpm --filter edge-functions quran:backend` for a release package.
That command refuses to write data while publication evidence is absent.
Preview packages must not be deployed. The raw Supabase CLI does not enforce
this project guard; always regenerate through the guarded release command.
Deploy with the Docker bundler. Do not use `--use-api`: its successful upload
does not include the static assets needed by this reader. Verify an available
grammar response after every deployment.

Publication evidence in `supabase/functions/quran-reader/assets/data/quran/publication.json` records
the published website/application-use grant reviewed on 2026-11-06. The original
source ZIP and notices are preserved. Package and deploy the backend first. Verify aligned and
unavailable occurrences, real latency, CORS and legacy responses before frontend
publication. A local Colima worker check does not replace those live checks.

## Lane dictionary (#20)

`GET /functions/v1/quran-reader/v3/dictionaries/lane/entries?root=سمو&lemma=ٱسْم` serves Lane entries
on demand through this existing function. The browser supplies verified grammar
stem annotations. The backend owns exact, reviewed root/lemma mappings and
exceptions; surface matching is not supported. The route does not contact Quran
Foundation or require provider credentials. It reuses CORS, read-only methods,
safe JSON errors, `no-store` responses and the per-isolate request budget.

`packages/api-contracts` owns the bounded request and structured response schemas.
`bundled-lane.ts` hides the mapping/index and file representations behind a single
lookup operation. It verifies file checksums before parsing. Paginated
lookups share the manifest and a cache of up to 256 validated articles per
function instance. Adding a new article at capacity evicts the oldest insertion.
Concurrent lookups share the catalogue read. Each caller
can cancel its own wait, and a later lookup can retry a failed read.
Cancellation or the request deadline ends the wait for a pending
pack read and returns 503. A failed article retains its ID with
`status: temporarily_unavailable` alongside successful matches. Index failures produce a safe 503
response, and an unmatched lookup returns an empty array.

The 256 largest articles in the audited bundle total 9.8 MB of decoded JSON.
Those articles, all bundled Mufradāt entries and the dictionary metadata
retained about 26.9 MB of heap in a local Node probe. When expanding the bundle
or changing its cache policy, measure the heap retained by parsed entries and
metadata against the Edge Function worker budget. Leave room for temporary
request allocations. See the
[bundle audit](https://github.com/usmaanalii/personal-tools/issues/137#issuecomment-7656231375) and
[Supabase worker limits](https://supabase.com/docs/guides/functions/limits).

Generate both backend datasets before a release:

```sh
pnpm --filter edge-functions quran:backend
pnpm --filter edge-functions lane:data
```

The Lane command uses Python 3 and the pinned, unchanged archive offline.
It writes the expanded catalogue, gzip packs, a checksum manifest and attribution
notices. `supabase/config.toml` includes these files in
the existing function bundle. Use the Docker bundler, as for morphology; a
successful server-side upload does not establish static-file inclusion.
Backend-owned tests cover the HTTP contract, actual source matches, checksum
failure and caching. Deno entry-point checks cover imports and types. Playwright
calls the real local Deno route using bundled Lane files and fixture verse data.
These checks do not establish hosted Supabase bundling or physical-device use.

Initial coverage is eight entries through three root mappings and two lemma
exceptions. See [source, licence and coverage](assets/data/lane/README.md).
Deploy and verify name/Allah matches, multiple mercy entries, no-match and retry
outcomes, CORS and existing content before frontend publication.
The #20 route is available in function version 9, recorded below.

## Mufradāt (#21, local implementation)

`GET /functions/v1/quran-reader/v3/dictionaries/mufradat/entries?root=رحم` serves the inspected original
Arabic entry through this function’s existing public read-only API pattern.
It accepts exact root and/or lemma keys with Lane’s request bounds.
The route requires no Quran Foundation call or credentials.
It shares the existing CORS, methods, safe errors, timeout and per-instance budget.
Successful responses distinguish a single match, multiple verified matches and missing results.
Source read failures produce a retryable temporarily unavailable page.

`bundled-mufradat.ts` verifies asset checksums and keeps up to 256 validated
articles per reader instance. Inserting an article beyond that limit evicts the
earliest inserted article. Later lookups validate evicted articles again against the
reader's packaged manifest.
Cancellation or the article request deadline ends the caller's wait even if a
file read is still pending. An article that arrives after cancellation is
discarded.
The source review, four-entry mapping set and CC BY-NC-SA 4.0 conditions are
documented in [Mufradāt sources](assets/data/mufradat/README.md).
Only original Arabic is distributed. No published English translation is included.

Before deployment, generate all three datasets:

```sh
pnpm --filter edge-functions quran:backend
pnpm --filter edge-functions lane:data
pnpm --filter edge-functions mufradat:data
```

The last command uses Python 3 and pinned offline inputs.
`static_files` includes `mufradat-data/entries/*.json`, the index, manifest and notice.
Deploy the complete function with the Docker bundler.
Verify name/Allah exceptions, رحم and حمد, missing data, invalid input, CORS,
existing Lane/content routes and bundle inclusion before frontend publication.
Local Node/MSW and Deno/browser evidence does not prove hosted deployment.
Version 10 includes the four entries. Live checks compare each hosted entry with
the pinned import output before frontend publication.

## Dictionary expansion (#44)

The v3 Lane collection accepts exact `root`, `lemma` and optional `cursor` parameters.
It returns at most 12 structured entries, the complete ordered `entryIds`, the catalogue checksum as `revision`, and nullable `nextCursor`.
Send continuation cursors with the same lookup.
Invalid, mismatched or expired cursors return 400.
The reader fetches every page and preserves successful entries when continuation fails.

Lane's expanded catalogue uses pinned XML root groups and exact indexed headwords.
It contains 18,889 entries in 591 deterministic gzip packs of at most 32 entries.
The Mufradāt catalogue combines the four original spans with 242 additional inspected spans.
The reader displays distinct successful stem matches separately and leaves uncertain associations ambiguous.
The v3 Mufradāt collection reports `ambiguous` when a lookup has several verified results.
It serves up to four articles per page.

Generate morphology, Lane and Mufradāt together with the commands above before every release.
Use the Docker bundler so `static_files` are included.
The selected morphology, Lane and Mufradāt assets total 13,075,513 bytes before function code and bundler overhead.
Offline dictionary occurrence reports are excluded from `static_files`.
Browser builds contain attribution notices and API client code; they contain no dictionary packs or entry files.

Each dictionary's `coverage.json` records the raw 114-chapter inventory, baseline and expanded associations, snapshot-verified denominators, unresolved keys and every word identity.
The overlap command in [Mufradāt sources](assets/data/mufradat/README.md#reproducible-import-and-delivery) verifies common input identity and hashes both reports.
The chapters 1–2 reference verifies 5,250 occurrences, including 5,221 in Al-Baqarah.
Expanded Lane associates 3,105 Al-Baqarah words; Mufradāt associates 1,258.
Both associate 1,099 of those words.
These associations identify source-related reading, without selecting contextual senses.
Unreviewed Mufradāt spans and production alignment beyond chapters 1–2 remain explicit gaps.

One local Deno measurement of كتب returned 22 Lane entries over two pages.
The first Lane page was 61,781 JSON bytes and took 43.5 ms cold and 0.4 ms warm.
The Mufradāt response was 21,571 bytes and took 3.6 ms cold and 0.3 ms warm.
These single-process measurements exclude gateway and network latency.
Version 11 was deployed with the Docker bundler before frontend publication.
The CLI reported a 12 MB script bundle.
Live HTTP checks compared all Lane entries for كتب, رزق, نفق and علم with the pinned local packs.
The same checks compared those four Mufradāt entries, both بعد entries and the original name/Allah entries with local imports.
The largest Lane group, روح, also returned all 56 entries across five hosted pages with exact local-source equality.
Rootless lookups, no-match, validation, methods, preflight/CORS and existing content/grammar checks passed.
The hosted catalogue still contains chapters 1–2 only.

## Lane match provenance (#45)

The v3 Lane collection provides optional per-result
`match: { kind: 'lemma' | 'root', key: string }` metadata to the shared contract.
Successful results identify the catalogue selection used to produce them.
Lemma mappings, including empty overrides, take precedence over roots.
Root matches identify source-group membership and do not select a contextual sense.
Unresolved associations return no entries. Failed entry reads retain their IDs
for retry. Every continuation retains the same lookup provenance.
The reader treats missing provenance as unavailable and never reconstructs it from
provider fields, query parameters or Arabic spelling.
See [matching policy and reader states](assets/data/lane/README.md#match-provenance-45).

Before publishing the frontend, regenerate all three datasets and deploy the
complete function with the documented Docker bundler. Verify live name/Allah lemma
selections, root matches across كتب continuations, unresolved roots, retired routes
and existing content/grammar. Then publish the frontend and run the narrow
unmocked deployment smoke. Keep fixture-backed browser evidence separate from
hosted verification and from full-Quran production access.

## Word source availability (#46)

`GET /functions/v1/quran-reader/v3/chapters/{chapter}/verses` can include an `availability` object on each
selectable word alongside its existing `grammar` field. Clients can treat a
missing `availability` field as unknown, including on older responses.

| Source             | Status                    | Meaning                                                                           |
| ------------------ | ------------------------- | --------------------------------------------------------------------------------- |
| `corpus`           | `lexical`                 | A verified stem has a root or lemma.                                              |
| `corpus`           | `grammar_only`            | The occurrence has verified morphology without a keyed stem.                      |
| `corpus`           | `missing`                 | The chapter was read and no usable analysis matched the occurrence.               |
| All                | `temporarily_unavailable` | The source read, validation or enrichment deadline failed.                        |
| `lane`, `mufradat` | `indexed`                 | One distinct article ID matched the verified stem keys.                           |
| `lane`, `mufradat` | `multiple`                | More than one distinct article ID matched. The index leaves sense selection open. |
| `lane`, `mufradat` | `missing`                 | The verified analysis has no lookup keys, or the index contains no matching IDs.  |
| `lane`, `mufradat` | `unknown`                 | Verified morphology or the index reader was unavailable for the lookup.           |

Each stem uses an exact lemma mapping first, including an explicit empty
override. An absent lemma mapping falls back to the exact root. The function
counts distinct IDs across stems. An index hit can still lead to an article
read failure when the client opens the dictionary.

The function shares each checksum-verified index with its article endpoint
within the worker. The handler receives each bundled dictionary as a source
with its own index and article operations. Concurrent requests share an index
load. A verse or coverage hint can time out after 200 ms while a dictionary
page continues waiting for the same load within its request deadline.
Word details retain their 500 ms dictionary budget. If only hints requested
the index, a later request can retry after the hint timeout. Cancelling an
article or verse request stops its wait and lets other requests continue using the same
load. Verses access only the bundled Lane catalogue and Mufradāt index and
their manifests. The loads run in parallel after grammar enrichment. A slow or
failed index leaves the other source, verses and grammar available.

In three local Deno HTTP runs, the Al-Baqarah first-page fixture had 230
selectable words and used the generated release assets. Fresh-process responses
took 52–53 ms at baseline and 76–78 ms with availability. The median of ten warm
responses per process was about 29 ms in both versions. The uncompressed JSON
grew from 89,849 to 107,025 bytes. Each updated process read the two indexes and
their manifests once, read zero article files and made the same number of
provider calls as the baseline. These measurements use the pinned provider
snapshot over loopback and exclude hosted gateway and provider latency.

After deployment, verify availability on Al-Fatihah and Al-Baqarah alongside
grammar and both article endpoints, and measure cold and warm hosted responses.

## Data coverage lookup (#68)

Use `GET /functions/v1/quran-reader/v3/coverage?mode=word&query=…` or
`mode=root`. The API reads pinned local sources. It requires no Foundation
credentials. Word results include up to 25 positions per page, the total,
and a continuation tied to the comparison key and index revision. A cursor
from another comparison key or index revision returns HTTP 400. The caller
can restart without a cursor. Each position has the imported Arabic spelling,
chapter, verse, word position, and ordered stem analyses with root, lemma and
a source variant where present.
Root results give the exact root and its distinct Corpus position count.
Each dictionary result gives its status and, when indexed, its count and
lemma or root match basis.

### Publication scope

The owner confirmed noncommercial Playground use on 2026-11-14. The published
Corpus terms permit attributed annotation use in a website or application.
Apply that grant to the bounded results displayed in Prototype. Preserve
the original imported spelling in each result and apply normalisation to
comparison keys only. Keep the unchanged Corpus 0.4 archive and reproduce
its Corpus and embedded Tanzil Uthmani 1.0.2 notices. The generated index
and verbatim notices stay in the function bundle, and the site links to the
public source notices. This decision covers the integrated lookup. A
downloadable, corpus-wide index needs a separate decision.
[Corpus terms](https://corpus.quran.com/download/) ·
[Pinned Corpus and Tanzil notices](assets/data/quran/README.md#publication-status)

Lane and Mufradāt contribute status, match basis, and counts per source.
Keep the source credits and licence links with the results via the page's
source notices. The underlying Lane mapping adaptation is CC BY-SA 3.0 US.
The reviewed OpenITI Mufradāt mapping adaptation is CC BY-NC-SA 4.0. Each
source retains its own licence and the lookup returns no headwords, entry IDs,
or article bodies.
[Lane source and licence](assets/data/lane/README.md#attribution-and-licence) ·
[Mufradāt source and licence](assets/data/mufradat/README.md#licence-and-attribution)

Quran Foundation evidence on the page is limited to documented chapter
availability and historical aggregate join counts. The lookup index uses
the Corpus archive alone. Each query reports Foundation coverage as
unmeasured. The site and lookup response carry no Foundation snapshot payload.
[Quran Foundation developer terms](https://api-docs.quran.foundation/legal/developer-terms/)

### Release checks

Generate the existing morphology and both dictionary bundles. Generate the
coverage asset from the workspace root:

```sh
pnpm --filter edge-functions coverage:data
```

The Docker bundler selects the coverage index, checksum manifest and verbatim
notice via the `quran-reader` `static_files` in `supabase/config.toml`. After
changing the array, run `pnpm --filter prototype test lexicon-release.test.ts`
before deploying.

Run the local function and verify word form, exact
root and a continuation against those generated assets. After approved
deployment, repeat the lookup checks on the hosted function before publishing
the Pages route. Confirm the route URL after Pages deployment and add it to
Quick access.

## Deployed history

Version 13 of the `quran` function was deployed on 2026-11-13 for #46 from
[`352d41b`](https://github.com/usmaanalii/personal-tools/commit/352d41b288dcb1a77af50b3a8f021c5db89ee57a).
Hosted verse responses included availability for Corpus, Lane and Mufradāt on
all 259 words checked in Al-Fatihah and Al-Baqarah page 1. Live checks also
verified occurrence grammar and both dictionary entries endpoints.

When deploying an isolated revision with the Docker bundler, stage it in a
directory shared with Docker. During the version 13 release, Colima could not
see the function entry point under `/private/tmp`. Bundling succeeded from a
staging directory inside the checkout.

Version 12 of the `quran` function was deployed on 2026-11-13 for #45.
The Docker release included regenerated morphology and both dictionaries. Live
checks verified the ٱسْم and ٱللَّه lemma selections, all 22 كتب root-related
entries across two pages, an unresolved root, the legacy Lane response,
Mufradāt, chapter and verse content, occurrence morphology, and CORS.

Previous deployment: function `quran` version 11, released on 2026-11-07 for #44.
It adds complete dictionary browsing with regenerated morphology and both lexicons.
Twenty-nine unmocked HTTP checks and one preflight passed before frontend publication.
Provider credentials, pre-live access and public JWT configuration remain unchanged.
Frontend publication follows through the Pages workflow.

Previous deployment: function `quran` version 10, released on 2026-11-07 for #21
with the Docker bundler and regenerated morphology, Lane and Mufradāt assets.
The four hosted Mufradāt entries match the pinned import output, including Arabic
wording, raw source ranges and page markers. Eleven live HTTP checks also cover
missing matches, invalid input, preflight/CORS, Lane, pre-live chapter content,
verse grammar and the legacy catalogue. The provider remains in pre-live.
Frontend publication follows through Pages.

Previous deployment: function `quran` version 9, released on 2026-11-06 from
[af358a5](https://github.com/usmaanalii/personal-tools/commit/af358a5626b42194769736ddaadc514b01928487)
with the Docker bundler and regenerated morphology/Lane assets. Eleven live HTTP
checks verified name/Allah matches, distinct mercy entries, no match, v2 chapters,
available grammar and meaning, legacy chapters, validation, CORS, methods and
preflight. Provider credentials and pre-live access were unchanged. Frontend
publication follows separately through Pages.

Previous deployment: function `quran` version 8, released on 2026-11-06 with
bundled grammar and unchanged credentials/access environment. Live HTTP checks
confirmed all 29 Al-Fatihah analyses and available/unavailable outcomes on
Al-Baqarah pages 1, 2, 13 and 15. Meanings, legacy responses and CORS checks
passed. The account still provides only the two pre-live chapters.
The complete 114-chapter corpus is bundled, but this is not live full-Quran
alignment evidence. Frontend publication uses the separate Pages workflow.

Version 7 used server-side bundling and returned temporary grammar failures
because its static assets were absent. Version 8 supersedes that deployment.

Function `quran` version 4 was deployed on 2026-10-30 with credentials configured. Live HTTP checks confirmed 2 pre-live chapters, all 7 Al-Fatihah verses, Al-Baqarah page 2 (2:21–2:40), and its final page (2:281–2:286), including Arabic text and translation 85. The resource catalogue confirmed that pre-live provides English translation 85 rather than 131; a temporary diagnostic was removed in version 4. Desktop and mobile browser checks passed against the live services with the local production build mounted at the website origin. The Pages workflow publishes the frontend integration when these changes are pushed to `main`; this backend deployment does not publish the static website.

## Verification and release

From the repository root using Node 24:

```sh
pnpm test:functions
pnpm --filter edge-functions test:coverage
pnpm --filter prototype test
pnpm --filter prototype typecheck
pnpm --filter prototype build
pnpm --filter prototype test:e2e
pnpm lint
```

The backend-owned specs in [`tests/`](tests/) exercise this handler through its Request/Response interface with MSW upstream responses. Coverage measures the handler, not the Deno environment/server entry point. Production static-site/layout browser checks use fixture content; neither proves real provider credentials. The separate deployment smoke uses the deployed website and real service responses. After credentials are saved and the function deployed, separately verify live chapters and verses, preflight, invalid-input rejection, and generic error responses. Never print token responses or request auth headers. Verify the frontend build contains no QF credentials before publishing. Commit/push and GitHub Pages release require the repository owner's approval.

Official references: [Content quickstart](https://api-docs.quran.foundation/docs/quickstart/), [token lifecycle](https://api-docs.quran.foundation/docs/quickstart/token-management/), [Supabase secrets](https://supabase.com/docs/guides/functions/secrets), [public function authentication](https://supabase.com/docs/guides/functions/auth).
