# Edge Function contracts

Choose an operation and check its access rules, pagination and failure responses. Use [OpenAPI](../../supabase/functions/README.md#openapi-catalogue) for exact request and response schemas. See [the migration baseline](edge-function-baseline.md) for earlier consumers and measurements.

- [Quran Word Sources](#quran-reader-v3) uses the shared `quran-reader/v3` service for word lookup, grammar, dictionaries, translations and tafsir.
- [Learning v1](#prototype-learned-vocabulary-v1) stores a signed-in reader's known words.
- [Account deletion v1](#account-deletion-v1) handles proof and confirmation.
- [Mushaf and migration](#mushaf-and-migration) covers printed pages and retired routes.

## Deployment and ownership

Supabase owns the `/functions/v1` gateway prefix. The version after each function slug belongs to this repository. Each capability owns its routes, authorisation, operations and adapters. Share common infrastructure in `_shared`. Compose readers in process. Split deployments only when security, lifecycle or measurements justify the extra boundary.

Keep native Request/Response handlers and Zod with zod-openapi. Revisit routing if repeated middleware or validation becomes expensive to maintain. [Decision](https://github.com/usmaanalii/personal-tools/issues/197) · [Routing trial](edge-function-baseline.md#routing-trial) · [Source rights](quran-resource-sources.md)

## Protocol rules

- Use lowercase kebab-case paths and camelCase JSON. A collection uses `items` and, when paginated, `nextCursor: string | null`. A literal Quran verse or Mushaf page keeps numeric paging. Run queries in deterministic order and validate that a continuation matches the operation, normalized input, owner where applicable, and current data revision when required. A cursor is neither an authorization grant nor a supported input format to construct client-side.
- Read with GET. Use PUT for a complete, repeatable learned state. Use POST for intent creation, batch status or commands. Reject unknown or repeated query parameters. Sole optional section selector is a comma-separated, unique `include` list. Reject unknown selectors and conflicting continuation inputs.
- Versioned business errors use RFC 9457 `application/problem+json`. The body is `{type:"about:blank",title:string,status:int,code:string,detail:string}`. Keep the status equal to the HTTP status and the code stable. Details are safe to show. Allow future extension members such as an opaque correlation ID. A browser cannot read a rejected-origin response across origins. Reader CORS preflight returns an empty 204 on allowed origins. Use simple GET for Mushaf. Gateway, platform, timeout outside the handler, and legacy responses may use their existing format.
- Keep safe defaults for each data owner. The reference chapter route uses `Cache-Control: no-store`, `Vary: Origin` and `X-Content-Type-Options: nosniff`. Keep private responses `no-store`. Introduce public freshness, validators or shared cache storage only after the source rights, origin variation, freshness budget and hosted evidence support them.
- Preserve canonical chapter, verse and word position. Preserve attribution, exact Arabic and source links. Distinguish a missing source result, an unresolved or unknown result and a temporarily unavailable source. Render lexical content as data. Translation markup is converted to inert text, preserving words and attribution and discarding markup, scripts, styles and footnotes.

## Quran Reader v3

All operations use GET under `quran-reader/v3`. Integers in path or query use decimal digits without signs, leading zeroes or spaces. Common errors include 400 `INVALID_QUERY`, 403 `ORIGIN_NOT_ALLOWED`, 405 `METHOD_NOT_ALLOWED`, and 429 `RATE_LIMITED`.

Reader admits up to 60 attempts per isolate per minute after origin, method and preliminary route validation. When chapter or verse reading is enabled, all other operations share a ceiling of 58 within those 60. An attempt can consume budget before the operation validates its parameters. A local 429 includes `Retry-After: 60`, exposed to allowed browser origins. Only Explorer also returns a delay for an upstream 429.

Service failures use 503 `CONTENT_UNAVAILABLE` when a required capability is unavailable, or 502 `UPSTREAM_UNAVAILABLE` when required provider content fails or violates the provider contract. The sections below specify when to return a successful partial result.

<a id="qurancom-content-explorer"></a>

### Quran.com Explorer

All five reads require an allowed origin and return `Cache-Control: no-store`. The server chooses the provider host and paths. It pauses Explorer reads on that isolate after an upstream 429 for the supplied delay in seconds (1–86400, otherwise 60).

- `GET /quran-com-content-explorer/audio?ayah=2:120&mode=ayah&id=7` returns a verified MP3 URL, provider path, environment and available timing for the selected aayah. Use `mode=word` with a one-based word position as `id`. Use `mode=ayah` or `mode=chapter` with an ID from that mode’s reciter list. These are separate namespaces. The browser loads media directly from an approved host without forwarding credentials. Segment offsets are milliseconds from the start of the file. Positions start at one and `through` marks the last word in a grouped segment. Chapter results include only the selected aayah’s timing. Missing timestamps leave the recording available. The production Qira’at scope check returned `invalid_scope` on 28 December 2026. Recheck the grant before enabling those operations.

- `GET /quran-com-content-explorer/study?ayah=2:120&view=169` returns a filtered projection with the requested key, view, environment, provider path and study items. Use a listed translation or tafsir ID, `related`, `media`, `hadith-en`, `hadith-ar`, `answers-en` or `answers-ar`. The server checks the work, language and passage before returning plain text. Commentary can cover a range. Translation notes come from up to ten distinct footnote IDs in the selected work. A missing note has null text. Previews request up to 50 related passages or ten hadiths or questions. Media describes the provider catalogue. Quran Reflect requires separate access.

- `GET /quran-com-content-explorer/details?ayah=2:120&view=verse` returns the environment, aayah key, provider path and filtered data. The `verse` view includes five scripts, structural references and words with English meanings and transliterations. The `layouts` view lists Mushaf metadata. The `intro-en` and `intro-ar` views return the selected chapter’s plain-text introduction from resources 1030 and 1028 respectively. The server rejects a mismatched verse, chapter or introduction resource. It filters end markers and malformed word records independently of the verse text.

- `GET /quran-com-content-explorer/sources` accepts no parameters. Each listing has a group, ID, language, name and optional detail. Use group and ID together. The server shares the nine collection reads and keeps the filtered Arabic and English listings in memory for five minutes.
- `GET /quran-com-content-explorer/translation?ayah=2:120` accepts one decimal chapter and verse pair. The result gives the environment and one translation with its ID, verse key, resource ID, attribution and plain text. The service requests Saheeh International only. A provider 404 returns `TRANSLATION_NOT_FOUND`. A mismatched key, work or malformed record returns 502 `INVALID_TRANSLATION`. Neither error includes the provider body.

### Chapters and verses

| GET path                            | Result                                                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/chapters`                         | No query. Returns 1–114 unique chapters in source order under `items`. The only Reader route that allows server GET without Origin. |
| `/chapters/{chapter}/verses?page=1` | Chapter 1–114 and page 1–15. Returns up to 20 verses with translation credit. Follow `nextPage` until null.                         |

Use [reading schemas](../../packages/api-contracts/src/quran-reading.ts) for fields. Word positions inherit chapter and verse. The default verse page can omit words. A comma-separated subset of `words,grammar,lane,mufradat` includes words and only the requested enrichment. Dictionary selectors request index hints. A failed word array leaves the verse readable.

For each accepted catalogue request, Reader generates a fresh UUID v4 and returns it in `X-Request-Id`, including on safe errors. Allowed browser origins can read it through `Access-Control-Expose-Headers`. Local throttling also exposes `Retry-After`. Never send a request ID. Reader ignores incoming values and keeps the same allowed request headers, cache policy and Problem Details bodies.

Preflight and origin rejection have no Reader ID. A gateway may respond before Reader runs. If the browser hides the response, record unknown status and omit the request ID. Neither ID grants access or belongs in a metric label. See [Trace a chapter failure](../../supabase/functions/quran-reader/README.md#trace-a-chapter-failure).

### Search and coverage

- [Search](../../packages/api-contracts/src/quran-search.ts) uses `/search?query=…&language=…`. Send 1–100 trimmed characters and `arabic` or `english`. Continue with the same normalised query and language. A ready page contains up to 20 distinct hits in provider order. Use `nextCursor` even on empty pages. Keep `unavailable` distinct from no matches. Highlight only validated half-open UTF-16 ranges. [How coverage affects totals](reader-sources.md#search)
- [Coverage](../../packages/api-contracts/src/quran-coverage.ts) uses `/word-root-coverage?mode=word&query=…` for up to 25 positions per page in canonical order. The Arabic query limit is 64 characters. Use `mode=root` without a cursor for an exact root count. Keep source spelling, attribution and per-source outcomes.

### Word study and dictionaries

[Word details](../../packages/api-contracts/src/quran-word-details.ts) uses `/chapters/{chapter}/verses/{verse}/words/{position}`. Chapter, verse and position start at one with maxima of 114, 286 and 999. An absent word or mismatched optional `arabic` expectation returns 404. A valid occurrence without an English gloss returns 200 with `translation.status` set to `missing`.

Use `include=grammar,lane,mufradat` or a subset. Each requested dictionary returns its own status and up to 12 exact lookups. Select a zero-based lookup with `laneLookup` or `mufradatLookup`. Pass its `nextCursor` as `laneCursor` or `mufradatCursor` on the same occurrence, source and lookup. Restart that source after a 400 `INVALID_CURSOR`. See [source outcomes](reader-sources.md#dictionary-reads).

For standalone articles, supply an exact `root`, `lemma` or both. Continue with the same lookup and `cursor`. A match does not select a contextual meaning.

| Collection                                                                             | Page                                                                                                                                |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [`/dictionaries/lane/entries`](../../packages/api-contracts/src/quran-lane.ts)         | Up to 12 items plus ordered `entryIds`, `revision`, `total`, `status` and `nextCursor`. A temporary failure can retain the item ID. |
| [`/dictionaries/mufradat/entries`](../../packages/api-contracts/src/quran-mufradat.ts) | Up to four articles with Arabic paragraphs, page labels and source links. Preserve all candidates on an ambiguous match.            |

## Prototype learned vocabulary v1

Prefix `prototype-quran-vocabulary-tracker/v1/me/learned-words`. Verify the authenticated non-anonymous session and infer the user. An `occurrence` uses canonical `chapter:verse:position`, constrained as in the vocabulary schema. Resolve identity and meaning on the server. Private responses use no-store, with 400 `INVALID_REQUEST`, 401 `AUTHENTICATION_REQUIRED`, 403 `ORIGIN_NOT_ALLOWED`, 405 `METHOD_NOT_ALLOWED`, 422 `OCCURRENCE_UNAVAILABLE` and 503 `LEARNING_UNAVAILABLE` where applicable.

| Route from prefix                              | Request and response                                                                                                                                                                                                                                                                                                                                                                             | Caller and compatibility                                                                                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET root                                       | `limit` defaults to 50, maximum 100. Accept `q`, `sort=recent\|oldest\|arabic`, `chapter`, `grammar=noun\|verb\|particle`, `root`, `group=chapter\|root`, `matching=qul`, and `cursor`. 200 `{items,totalLearned,nextCursor,chapters,hasUnavailableAnnotations}` for search. Items retain `identityKey`, `occurrence`, nullable `meaning`, and zoned `learnedAt`. Grouped items include `group`. | The Prototype sends `sort=recent` even for the default view. A request with only `limit` or `cursor` retains ordinal enumeration and the original response shape for deployed clients. |
| POST `/status`                                 | `{occurrences:Occurrence[]}`, 1–200. 200 `{items:[{occurrence,status:"known"\|"unknown"\|"unresolved"}]}`. Preserve input identity and order.                                                                                                                                                                                                                                                    | `page`. The reader batches statuses to colour known words and preserve the unresolved state.                                                                                           |
| PUT `/{occurrence}`                            | Empty body. 200 `{occurrence,learnedAt}`. Repeated learn preserves learned state and timestamp.                                                                                                                                                                                                                                                                                                  | `learn`. The reader and library use the canonical occurrence and timestamp.                                                                                                            |
| POST `/{occurrence}/removals`                  | Empty body. 200 `{removalId:uuid\|null}`. Repeated removals return the current receipt. Use null when the identity has no saved record.                                                                                                                                                                                                                                                          | `remove`. The library offers undo only with a receipt.                                                                                                                                 |
| POST `/{occurrence}/removals/{removalId}/undo` | Empty body and UUID receipt. 200 `{occurrence,learnedAt}`. 409 `REMOVAL_CHANGED` on competing or superseding changes.                                                                                                                                                                                                                                                                            | `undo`. The library restores or reloads using the existing conflict flow.                                                                                                              |

Keep the existing 4,096-byte mutation body budget, privileges, transactional receipt binding and RLS. Deno can expose a request stream for a zero-byte body. For empty-body operations, check that the stream contains zero bytes and stop reading at the first nonempty chunk.

Search combines NFC, mark-insensitive Arabic substring matching and
case-insensitive English substring matching. `q` allows up to 120 characters
after trimming, `root` up to 12, and `chapter` is 1–114. `totalLearned` and
`chapters` describe the entire active library. `hasUnavailableAnnotations`
flags temporarily unannotated words that passed the non-linguistic filters
when a linguistic filter is active. Those words stay in the results.

Date sorts use learning time to the millisecond. Arabic sort uses Arabic ICU
primary collation. All sorts break ties by ordinal identity key. Chapter groups
sort by chapter number. Root groups sort by Arabic root, followed by no verified
root and temporary unavailability. Each `group` carries `key`, `kind` and
`total`, plus `chapter` for a chapter or `label` for a root. Group totals
cover the filtered library before pagination. A word with several roots uses
one page slot in each root group and counts once towards `totalLearned`.

Quran.com spelling is the default for root and grammar matching. Use
`matching=qul` to select the separate QUL annotation catalogue. Both matching
options return the searchable library shape. A request with only `limit` or
`cursor` retains ordinal enumeration with its original shape and continuation.

Continue with the same query options and limit. The cursor binds the owner,
query, source revision and library revision. A malformed cursor or one issued
for a different query, account or revision returns 400 `INVALID_CURSOR` in
search mode. Restart at the first page. The count, groups and rows share a
database snapshot under the authenticated owner policy.

Apply the SQL migration and provision the private catalogue before deploying
the backend. Verify search on the deployed backend before publishing a client
that uses it.
[Catalogue preparation and release](quran-vocabulary-identities.md#publish-the-private-library-catalogue)

## Account deletion v1

The intent endpoint and the Next.js cookie adapter cap JSON commands at
4,096 bytes. Cancel and confirm Edge commands require a zero-byte body.
The Edge intent operation shares an eight-second budget across session
validation, body parsing and preparatory Auth and database calls. Proof
session cleanup and deletion reconciliation each get a separate bounded
attempt so recovery can finish after the original deadline. The hard delete
retains its ten-second limit. The Next.js adapter gives session verification
and forwarding a shared 30-second budget after parsing. It clears the
session cookies only after a terminal deletion response.

Prefix `account-deletion/v1/intents`. Requests require the verified active session that began the intent and the existing app/origin rules. Return 400 `INVALID_REQUEST`, 401 `AUTHENTICATION_REQUIRED`, 403 `ORIGIN_NOT_ALLOWED`, 405 `METHOD_NOT_ALLOWED`, 409 `INVALID_INTENT`, 429 `VERIFICATION_LIMITED` (with a retry delay when known), and 503 `DELETION_UNAVAILABLE` as applicable. Preserve claim reconciliation when a provider result is ambiguous.

| Operation            | Request                                            | Success and caller                                                                                                                |
| -------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| POST root            | `{app:"prototype"\|"next"}`.                       | 201 `{status:"sent",intent:uuid}` for callback setup in both apps.                                                                |
| POST `/{id}/verify`  | UUID path and `{code:string}` of 1–512 characters. | 200 `{status:"verified"}` allows final confirmation.                                                                              |
| POST `/{id}/cancel`  | UUID path and empty body.                          | 200 `{status:"cancelled"}` or 202 `{status:"pending"}` if a claim is active.                                                      |
| POST `/{id}/confirm` | UUID path and empty body.                          | 204 empty on terminal deletion or 202 `{status:"pending"}`. Both apps distinguish pending from sign-out after confirmed deletion. |

## Mushaf and migration

Use [`GET mushaf-reader/pages/{page}`](../../packages/api-contracts/src/quran-com-mushaf.ts) for pages 1–604. Keep line order, glyphs, word references, Arabic, verse markers and decorations together. Check `fontSha256` before rendering. See [edition publication](../operations/mushaf.md).

[Retired operations](https://github.com/usmaanalii/personal-tools/issues/202#issuecomment-7968154974) include the Mushaf `/page-1` path (404). Use `/pages/1`. [Reader v2 and the private root POSTs](https://github.com/usmaanalii/personal-tools/issues/203) are retired. Old Reader routes return 400 from allowed origins. Private root paths return 404 after gateway acceptance. Account deletion can fail authentication earlier.

Deploy and verify replacements before publishing dependent clients. Confirm retired paths separately. Follow [compatibility and recovery steps](../../.github/workflows/README.md#verification-and-recovery).
