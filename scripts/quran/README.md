# Qur’an reader performance measurements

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
python3 apps/prototype/scripts/lane-data/import.py --output "$PWD/lane-benchmark-data"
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

For required-only word details, run:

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
python3 apps/prototype/scripts/lane-data/import.py --expanded --output "$PWD/lane-benchmark-data"
python3 apps/prototype/scripts/mufradat-data/import.py --expanded --output "$PWD/mufradat-benchmark-data"
node --experimental-transform-types scripts/quran/measure-enriched-word.mts "$PWD/lane-benchmark-data" "$PWD/mufradat-benchmark-data"
```

This uses a synthetic Foundation response and a small Corpus occurrence with
real generated dictionary assets. It checks source outcomes, provider and
morphology call counts, and asset reads over one initial and 40 warm requests.
It reports body bytes and latency but does not establish a production budget.
Delete both generated asset directories when finished.
