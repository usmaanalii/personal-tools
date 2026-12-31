# Quran Translation & Grammar

The `quran-reader` function also serves Quran.com Explorer, Quran Word & Root Coverage and the Next connection demo. Keep its route stable for all four clients.

[Quran.com Explorer](../../../docs/architecture/edge-function-contracts.md#qurancom-content-explorer) uses the existing Content credentials for audio metadata and timing, source metadata, translations, tafsir, footnotes, related passages, hadith, published answers, verse scripts, words, layouts and chapter introductions. Qira’at requires its own grant. The Reader continues to use translation 85. Deploy the function before publishing the Explorer client. Both tools follow the same environment switch.

Serve public chapters, verses, word details and search through `/functions/v1/quran-reader/v3`. Quran Foundation supplies live content. [Corpus, Lane and Mufradāt](assets/data/) supply local enrichment. Standalone dictionary and coverage reads work without provider credentials. No database, service role or reader session is required.

- [Call the API](../../../docs/architecture/edge-function-contracts.md#quran-reader-v3) for routes, limits and response fields.
- [Configure Prototype](../../../apps/prototype/README.md#quran-api-setup) to use the service.
- [Release or recover the backend](../../../.github/workflows/README.md#edge-function-releases) before publishing dependent clients.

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

For local development copy [the template](../.env.example) to the ignored `supabase/functions/.env` and allow your exact browser origin. Use test credentials. [Environment selection](environment.ts) falls back to `QF_CLIENT_ID` and `QF_CLIENT_SECRET` only if both pre-live fields are empty in pre-live.

Keep production credentials in Supabase secrets and a password manager. Never put them in local files, logs, chat or browser code. Rotate a compromised secret at Quran Foundation, replace the matching Supabase secret and redeploy to discard cached tokens.

## Production access

Use [pre-live](https://api-docs.quran.foundation/docs/quickstart/) for Al-Fatihah and Al-Baqarah. Request production Content and Search access in the [Developer Console](https://api-docs.quran.foundation/request-access/). Keep both credential pairs installed and `QF_ENV=prelive` until approved. Both environments request translation 85 by M.A.S. Abdel Haleem.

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

### Trace a chapter failure

1. Use the UTC time and the full `Request` UUID in the chapter diagnostic. The local `Reference` and frontend `Build` cannot identify a function invocation. If the status is unknown, check the last milestone. Without a readable response, the browser cannot confirm an origin rejection, a gateway failure or a Reader failure.
2. Search the project's `quran-reader` function logs near that time for the exact `requestId` and operation `load-chapters`. Reader writes one JSON line under 1 kB on final failure. It includes elapsed milliseconds, the function version and one cause. Check configuration for `server-configuration`, provider permissions for `provider-credentials`, upstream availability for `http`, response shape for `schema`, the existing time budget for `deadline` and request budgets for `rate-limit`. Keep request data, credentials, SQL and raw errors out of logs and tickets.
3. Match `functionVersion` to the [verified backend deployment](../../../.github/workflows/README.md#verification-and-recovery) for this project. Reader reads the numeric suffix of [`DENO_DEPLOYMENT_ID`](https://supabase.com/docs/guides/functions/secrets). A null version means no verified version was available from the runtime. Never substitute the isolate ID.

Successful responses, recovered token refreshes, cancellations and input errors produce no failure record. A browser can also fail while decoding a successful response. Missing logs alone prove nothing. Check promptly because [retention depends on the plan](https://supabase.com/pricing) and [function log limits](https://supabase.com/docs/guides/functions/limits) apply.

On an authorised test deployment, confirm that an allowed browser can preflight with the existing headers and read distinct IDs on a valid GET and a GET with `?invalid=1` (400). Check a denied origin in the browser and compare gateway and function logs. With a controlled configuration failure in an isolated project, match the 503 ID to exactly one record and the verified run. Confirm separately that a gateway rejection never reached Reader. Record the project, revision, run and outcomes without copying request data.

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

## Quran Reader v3

[The HTTP handler](reader-http.ts) checks origins, methods, query parameters and request budgets. Only the chapter catalogue accepts a server GET without Origin. CORS restricts browser reads. An allowed origin or public API key cannot authenticate a user. Keep private operations in authenticated functions.

[The provider adapter](quran-foundation.ts) uses fixed HTTPS hosts, rejects redirects and keeps separate Content and Search tokens in memory. Concurrent callers share token acquisition. Renew 30 seconds before expiry and retry once after a 401. Never log or return upstream errors, tokens or auth headers. Responses use `no-store`.

| When changing | Check                                                                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Search        | [Ranking, canonical text and coverage](../../../docs/architecture/reader-sources.md#search)                                                                                    |
| Word data     | [Occurrence validation and source availability](../../../docs/architecture/reader-sources.md#word-availability)                                                                |
| Dictionaries  | [Index and article failures](../../../docs/architecture/reader-sources.md#dictionary-reads), [Lane](assets/data/lane/README.md) and [Mufradāt](assets/data/mufradat/README.md) |
| Capacity      | [Request limits](../../../docs/architecture/edge-function-contracts.md#quran-reader-v3) and [isolation benchmark](../../../scripts/quran/README.md#reader-v3-isolation)        |

### Deadlines and cancellation

The [default read deadline](../_shared/read-deadline.ts) is eight seconds. Catalogue and verse requests include token waits and renewal. Search shares its deadline across ranking, chapter lookup and fetching the matched verses. A required upstream timeout returns 502. Optional failures leave readable content intact.

Morphology and dictionary hints each have 200 ms on verse pages. Coverage hints also get 200 ms. Word details run the requested dictionaries in parallel with 500 ms each inside the request deadline. A caller can stop waiting while another request continues using a shared token or index load. Use `waitForSource` when the underlying read cannot be aborted. Check elapsed time after synchronous parsing.

## Data coverage lookup (#68)

Use [word and root coverage](../../../docs/architecture/edge-function-contracts.md#search-and-coverage) for word positions or exact root counts. Word cursors bind to the comparison key and index revision. On a stale cursor restart without it.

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

## Verification and release

1. Run `pnpm test:functions`, `pnpm --filter edge-functions test:coverage` and `pnpm --filter edge-functions check:deno`. For a `static_files` change also run `pnpm --filter prototype test lexicon-release.test.ts`.
2. Build all four datasets with `pnpm --filter edge-functions reader:assets`. Never deploy preview output. The raw CLI cannot enforce the [publication guard](assets/data/quran/README.md#publication-status). Use the [Docker release procedure](../README.md#development-and-deployment) from a directory Docker can read. A successful server-side upload alone can omit static files.
3. Before frontend publication, check live chapters, CORS, invalid inputs, safe errors, retired routes and `no-store`. Verify word positions, translations, attribution and grammar on Al-Fatihah and Al-Baqarah pages 1, 2 and 15. Check the first, middle and last words of a long verse. Whole-verse fallback alone cannot verify word data.
4. Check each optional source independently. Verify aligned and unavailable grammar, name and Allah lemma overrides, a missing root, Lane pagination for كتب, both بعد articles, word and root coverage and a continuation. Measure cold and warm requests separately. In production open English and Arabic search results beyond chapters 1–2.
5. After approved publication, run [the unmocked smoke](../../../apps/prototype/README.md#deployment-smoke). Roll back dependent clients before restoring an incompatible backend.

Use the active `quran-reader` slug. The handler retains the retired `quran` prefix for rollback. See the [deployment history and measurements](https://github.com/usmaanalii/personal-tools/blob/9401b2180763fc23b418e12027f004b8547aba61/supabase/functions/quran-reader/README.md#deployed-history) for earlier releases.
