# Qur’an reader performance measurements

Use these local workloads to compare revisions with the same inputs. Record hosted latency separately. The [historical baseline](../../docs/architecture/edge-function-baseline.md) gives earlier measurements.

## Reader v3 isolation

Use Node 24 from the repository root. Generate the expanded Lane bundle once.
Run each workload in a fresh process. No requests leave the process.

```sh
pnpm --filter edge-functions lane:data
node --test scripts/quran/reader-isolation.test.mjs
for mode in verse lane mixed mixed lane verse lane mixed verse; do
  node scripts/quran/measure-reader-isolation.mjs "$mode"
done
```

Each run creates a Reader handler with only the requested sources. A round
reads a synthetic one-verse page, the first Lane page for كتب, or both
concurrently with the verse started first. The script times each request
through body consumption and reports the first round separately from 29 warm
rounds. It rejects failed or empty pages, incomplete Lane results and changes
in response bytes. The test compares body hashes across workloads.

CPU time covers the rounds, including the benchmark's checks. Peak resident
memory covers the whole Node process through those rounds, including imports.
The mixed run sends twice as many requests. The separate burst probe runs
after the resource measurements and uses fresh handlers.

On macOS arm64 with Node 24.24.0 and Reader at `484a518`, three runs per
workload gave these ranges. The last two columns cover the entire workload.

| Workload | Warm verse p95 (ms) | Warm Lane p95 (ms) | CPU (ms) | Peak RSS (MiB) |
| -------- | ------------------: | -----------------: | -------: | -------------: |
| Verse    |           0.39–0.69 |                  — |    45–56 |        116–118 |
| Lane     |                   — |          1.27–1.71 |  140–144 |        144–146 |
| Mixed    |           0.39–0.89 |          1.42–5.14 |  157–191 |        143–149 |

The verse response stayed at 132 bytes and Lane at 61,991 bytes. Verse-only
runs opened no Lane files. Lane and mixed runs each opened three. These
figures exclude gateway and provider latency. Repeating one root exercises a
warm cache and says little about many distinct lookups or hosted memory limits.

At that revision, 60 successful Lane requests blocked the next verse on the
shared handler. A separate verse handler returned 200.

The current burst probe sends 60 Lane requests to a fresh combined handler.
Expect 58 successful reads and two 429 responses. Two concurrent verse reads
then succeed. The third gets 429 with `Retry-After: 60`. A separate reader
still returns 200. On a worker that already served two reading requests,
the remaining capacity can all go to other routes.

Before changing the reserve or splitting deployments, compare local 429s
across routes in hosted traffic. Provider throttling omits `Retry-After`.

## Historical v2 baseline

Use the following harness only with checkouts that still serve v2.

`measure-baseline.mts` compares the existing verse and legacy Lane routes in a
specified checkout. It exercises the real handler with one-word and synthetic
128-word Foundation fixtures and generated Lane assets. It records the first request, warm p50, p95,
minimum and maximum, response bytes and SHA-256, token and content calls, and
asset reads. Each route uses a new handler; the first verse request is also the
first request in the process. The long-verse and first Lane requests use a process already warmed by
the short-verse case. Warm samples reuse each route's handler
and the Lane reader. No requests leave the process.

From an installed checkout, use Node 24 and absolute paths. Generate the small
pinned Lane fixture and run the same harness for each revision:

```sh
python3 supabase/functions/quran-reader/assets/scripts/quran-data/import-lane.py --output "$PWD/lane-benchmark-data"
node --experimental-transform-types scripts/quran/measure-baseline.mts "$PWD" "$PWD/lane-benchmark-data" 40
node --experimental-transform-types scripts/quran/measure-baseline.mts /absolute/path/to/baseline-checkout "$PWD/lane-benchmark-data" 40
```

Remove `lane-benchmark-data` afterward. The baseline checkout needs the
workspace dependencies installed; use the same Node version, generated assets,
hardware and sampling procedure for each revision. The 50-sample limit keeps
each route below the handler's request rate limit. Repeat in separate processes,
alternating revisions, and retain each run rather than averaging cold and warm
measurements. Response hashes compare the exact fixture output; token, content
and file counts expose changes in provider traffic and source caching.

These are small fixture measurements, not production latency or capacity
estimates. They exclude gateway, provider, real verse size and full morphology
and dictionary data. A first process request includes runtime initialization;
it is not proof of a hosted cold start. Hosted measurements must identify the
deployed revision, route, client location, sample count, percentiles, byte
sizes, errors and worker state when known. Hosted upstream call counts require
provider-side instrumentation; do not infer them from client timings.

For regression budgets, first collect repeated representative baseline runs
under controlled conditions and measure natural run-to-run variation. Compare
matching routes, inputs and cache states; investigate payload or call-count
changes against the contract. Choose latency limits only after establishing a
stable environment and an acceptable user-facing target. A limit based on a
small uncontrolled sample or on these fixture timings would not establish a
production service objective.

## Reader v3 word details

For required-only word details, run the following command.

```sh
node --experimental-transform-types scripts/quran/measure-word-details.mts
```

This uses synthetic four- and 128-word provider responses and a fresh handler
per case. It measures one initial and 40 warm requests per case, their response
sizes, and provider call counts. Optional sources are configured to count and
reject reads. The command fails unless each case makes one token call, one
content call per request and zero optional reads. Repeat it in separate processes
and treat its timings as fixture evidence, with the same limits described above.

To measure a word with all three optional sources, generate the expanded pinned
assets and pass their absolute directories:

```sh
python3 supabase/functions/quran-reader/assets/scripts/quran-data/import-lane.py --expanded --output "$PWD/lane-benchmark-data"
python3 supabase/functions/quran-reader/assets/scripts/quran-data/import-mufradat.py --expanded --output "$PWD/mufradat-benchmark-data"
node --experimental-transform-types scripts/quran/measure-enriched-word.mts "$PWD/lane-benchmark-data" "$PWD/mufradat-benchmark-data"
```

This uses a synthetic Foundation response and a small Corpus occurrence with
real generated dictionary assets. It checks source outcomes, provider and
morphology call counts, and asset reads over one initial and 40 warm requests.
It reports body bytes and latency but does not establish a production budget.
Delete both generated asset directories when finished.

## Search request budget

Run the same synthetic workload from an installed checkout against any
installed comparison checkout:

```sh
node --experimental-transform-types scripts/quran/measure-search.mts /absolute/path/to/baseline
node --experimental-transform-types scripts/quran/measure-search.mts "$PWD"
```

The harness intercepts all requests in process. A normal 20-hit page used
22 provider data calls, an empty page used two, and both fetched two tokens
on a fresh handler. On a 30-hit fixture, data calls dropped from 32 to 22.
The response remained 2,938 bytes. With two provider stages delayed by
150 ms each and a 250 ms request budget, the baseline returned 200 after
312 ms. The new handler returned 502 after 255 ms and cancelled the
request-owned work. These are controlled fixture results. Upstream auth retries
can add calls, and the timings do not represent Supabase or Quran Foundation.

## Learned vocabulary query work

Start an isolated Supabase local database with the repository migrations
applied. Run the SQL benchmark with `psql` against that database only:

```sh
psql "$LOCAL_DATABASE_URL" -X -f scripts/quran/measure-vocabulary-library.sql
```

The script inserts three synthetic owners and two annotation catalogues within
a transaction that it rolls back. It calls the same RPC under the
authenticated owner policy at 50, 500 and 5,000 saved words. It records database
JSON bytes and warm statement timings for recent, oldest with an English
filter, chapter grouping with Arabic sort, Foundation root grouping, and QUL
root grouping with linguistic filters. It also exercises a QUL grouped
continuation and expands the installed SQL body to show the full Foundation
root grouping plan under the same role.

The Postgres 17.11 fixture run returned at most 51 rows including lookahead.
At 5,000 words, recent used 441 warm buffer hits for a 6,241-byte RPC result.
Foundation root grouping used 15,441 buffer hits for a 10,466-byte result.
In the expanded plan, root grouping produced 5,476 memberships from 5,000
words and sorted only the leading 51 for the page. The measured cost lies in
joining annotations and calculating global facets and memberships. The
bounded response alone cannot reveal that work. These measurements do not
establish a hosted latency target or exercise a cold cache or concurrent
workload.
