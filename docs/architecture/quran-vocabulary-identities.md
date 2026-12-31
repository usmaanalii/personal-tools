# Qur’an vocabulary identities

Generate private learning data, [configure the service](#local-and-hosted-setup) or [publish the library catalogue](#publish-the-private-library-catalogue). For the reading experience see [Quran Vocabulary](../prototype/vocabulary.md).

A **word occurrence** names one canonical Mushaf position as `chapter:verse:position`. A **learning identity** is normalized Arabic under a numbered rule set. Different occurrences can share a learning identity. Keep the version, key, and original occurrence with a learning record so later migrations can recover its provenance.

## Private generation

Run `pnpm --filter prototype quran:vocabulary` from the repository root with Node 24 and `unzip`. The command writes to `apps/prototype/data/quran/vocabulary-private/v1/`. Move an existing output directory aside before regenerating. Generation refuses to overwrite an existing output file. The repeatability regression compares all five artifacts byte for byte.

The generator checks the exact 604 QUL QCF V2 1421H page JSON files by hashing their ordered page digests. It reads the pinned Quranic Arabic Corpus 0.4 archive through the existing morphology importer. `manifest.json` records the source revisions, checksums, identity version, and index checksum. `NOTICE.txt` preserves the Corpus and embedded Tanzil notices. `trace.json` retains the original QUL spelling, Corpus spelling and raw segment evidence along with each decision. `report.json` lists actual merges, unresolved references, and potential collisions. Only the index and manifest are needed for lookup.

Keep these artifacts in private storage, outside Pages and deployable function bundles, pending confirmation of the specific Arabic source and derived identity distribution rights. The release decision also needs the required source notices and credits. [#180](https://github.com/usmaanalii/personal-tools/issues/180) · [Qur’an resource sources](quran-resource-sources.md)

## Version 1 rules

- Verify the occurrence and compare full spelling after NFC, removal of presentation tatweel, removal of explicit layout and pause marks, and conversion of the QUL dotless-head-of-khah sukun mark to sukun. Leave recitation marks, hamzah and its written seat, dagger alif, internal vowels, and shaddah in the spelling. A verse with different token counts in the two sources receives baseline identities throughout.
- With verified morphology, remove the Corpus `Al+` segment from a noun or adjective. For sun letters, require the written article and the matching initial assimilation pattern before removing the shaddah. Other prefixes and suffixes stay part of the key.
- Remove a short vowel or tanwin at the end of a verified noun or adjective stem when it matches the annotated grammatical case. The verified indefinite accusative tanwin carrier can go with its ending. Dual and sound masculine plural endings stay intact. Forms whose case requires a different or uncertain orthographic rule retain that spelling.
- Use the normalized Mushaf spelling when morphology is missing, does not align, or a proposed rewrite is contested. A proposal that converges with a different annotated analysis or an unverified spelling keeps its baseline. Report potential homographs in the trace for review. Root and lemma cannot create an equivalence. The Corpus analysis can veto a rewrite when evidence conflicts.

## Batch lookup

For a local lookup, run the standalone backend from the repo root:

```sh
vocabulary_index=apps/prototype/data/quran/vocabulary-private/v1
deno run --frozen --config supabase/functions/prototype-quran-vocabulary-tracker/deno.json \
  --allow-read="$vocabulary_index" --allow-net=127.0.0.1:8787 \
  supabase/functions/prototype-vocabulary-identities/preview.ts

curl http://127.0.0.1:8787/identities \
  -H 'content-type: application/json' \
  --data '{"occurrences":["1:6:2","1:7:1","1:1:999"]}'
```

Use `@scratch-pages/api-contracts/quran-vocabulary` for the browser-safe schemas. Send one JSON POST per page with up to 200 references and 4,096 request bytes. Results preserve input order, including duplicates. A resolved result returns the Arabic key and the batch identifies its version. An unresolved result means the verified index has no identity for that reference. Retry an HTTP 503 as an index failure. A 503 supplies no per-word results and must never be interpreted as an empty vocabulary. The local listener loads and verifies the file once, then applies the batch in memory with zero upstream calls.

## Learning records

The vocabulary prototype uses the owner ID `quran_vocabulary` under
[#139](https://github.com/usmaanalii/personal-tools/issues/139). Its source lives in
`apps/prototype/quran-vocabulary-tracker`. It owns `public.prototype_quran_vocabulary__known_words`
and the `prototype-quran-vocabulary-tracker` Edge Function. The table stores an owner,
identity key and version, the original occurrence, and the server's learning
time. Resolve the translation from the original occurrence when it is needed.
The owner can read active records. The service role writes after the Edge
Function verifies the Supabase session and resolves the submitted occurrence.
New learning requires a nonblank contextual translation.

Each account and identity has one record. Transactions for that pair run in
commit order, including the first write. Removal hides the record and returns
an undo receipt. Undo restores the original metadata only while that receipt
still matches. Relearning saves a fresh occurrence and timestamp. Account
deletion removes both active and removed records through the user foreign key.

The Learning function owns its [Deno import map](../../supabase/functions/prototype-quran-vocabulary-tracker/deno.json) and lockfile. Run `pnpm --filter edge-functions check:deno` to check the deployed entry point and local identity preview with those versions. Updating Reader’s import map or lockfile alone leaves Learning out of the deployment.

Each warm Learning instance keeps one validated translation when Storage supplies a quoted, strong ETag. It sends that version with the next request. A matching `304` reuses the translation. A new `200` response replaces it after validation. Without a usable version the function reads the full file. A storage failure still fails the operation. The cache contains shared translations only.

## Local and hosted setup

For local integration, create a private Supabase Storage bucket and place the
generated `manifest.json` and `index.json` at its root. Add the matching
`english-wbw-translation.json` export. Set `QURAN_VOCABULARY_PRIVATE_BUCKET`
to its name and `QURAN_VOCABULARY_ORIGINS` to the comma-separated browser
origins in the Edge Function environment. Use the same local Supabase project
in Prototype's `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
Set `VITE_QURAN_VOCABULARY_LEARNING=true` to enable the reader controls.
Run `supabase functions serve prototype-quran-vocabulary-tracker --env-file <local-env>`.
The Supabase service key stays in the Edge Function environment. The page status request returns known, unknown or unresolved for each occurrence.

Use fixture data for local verification. Confirm the production rights and
required attribution for the exact identity and translation sources before
provisioning hosted Storage or deploying the learning function.

To enable or disable hosted vocabulary learning, set the
`VITE_QURAN_VOCABULARY_LEARNING` GitHub repository variable to `true` or
`false` and run a fresh Pages release from `main`. Vite reads the switch at
build time. After publication, open a word in the hosted reader and check
that the learning controls match the setting.

## Account reviews

Pages and PR previews support review in QUL editions. Guests can practise without a backend. For account reviews, configure the [learning service](#local-and-hosted-setup) and [private library catalogue](#publish-the-private-library-catalogue) in the same Supabase project. Use the QA project for protected previews. Apply migrations through [the review migration](../../supabase/migrations/20261229095619_prototype_quran_vocabulary_reviews.sql). Allow the site origin for learning and [sign-in callbacks](../prototype/accounts.md). Keep `quran_vocabulary_private` outside the exposed API schemas. The browser uses the learner’s session to call the five public review functions through PostgREST. It needs no service key.

The account owns one active round. Starting another returns the active one. A rating locks that round and updates its next position and the occurrence’s schedule in one transaction. Duplicate submissions return the saved progress. A separate retry keeps the first results and leaves scheduling alone. The first round fixes the account’s time zone for calendar dates across devices. Server time determines the review day.

Before enabling signed-in choices, apply the [recognition migration](../../supabase/migrations/20261229235744_prototype_quran_vocabulary_recognition.sql). It replaces the rating function and the private round formatter without rewriting saved rounds. Keep the previous review migration in place. Deploy the database change first. To roll back the interface, keep this compatible migration and restore the previous client.

For whole-round Multiple choice, apply the [choice rounds migration](../../supabase/migrations/20261230152515_prototype_quran_vocabulary_choice_rounds.sql) after the recognition migration and before deploying the client. The page and library check the selected QUL meanings against the same groups of three. If only some qualify, the learner can explicitly start with that subset or keep the full selection in Guided recall.

The client calls `start_review` with `practice_mode = 'choice'`. The database stores a guided round with `multiple_choice` set and adds `multipleChoice: true` to the response only for these rounds. Older clients can resume them as Guided recall. Updated clients open the choices immediately, including after a resume or retry. Existing Guided recall and Mushaf responses stay unchanged.

Both modes with choices send `recognised` to `rate_review` as soon as the learner selects the correct meaning. The database stores that rating and adds a new occurrence to the review list without a due date. Existing schedules, streaks, reminders and Known records stay intact. Wrong choices use the existing `missed` rating. The app waits for confirmation before enabling the next card. If confirmation fails, **Retry save** resubmits the original answer.

Older clients accept only three ratings. The round response projects a recognition as `rating: "skipped"` with `recognised: true` in both current and first attempts. Older clients can resume and display it as skipped. Updated clients read the flag and count it only as recognised. Actual skips omit the flag. The existing account deletion cascade covers both attempts and review items.

### Practice reminders in the reader

Deploy the Learning function before publishing the reader. The existing review migration supplies the data. The signed-in QUL reader requests reminders with `includePractice: true` on the learned-word status request. Other callers keep the previous response and skip the extra lookup.

The function reads Known keys and review state in parallel using the caller’s session. It joins difficult occurrences against the private spelling index. An exact miss takes precedence over an earlier due date for another occurrence. Otherwise, the earliest due miss with the same identity supplies a link in word details. Root matches alone do not qualify. Only the tested occurrence gets a marker.

The reader refreshes status after a saved answer and when the window regains focus. It never infers mastery from a local rating. If the review lookup fails, `practice: "unavailable"` lets the reader retry while retaining Known coverage.

Each status batch loads the account’s full review list into the Learning function. In a local PostgreSQL 17 check with an 80,000-word synthetic catalogue and no active round, two warm calls to `review_state` took 3–4 ms each for 1,000 reviews (61 KB of JSON) and 36–38 ms each for 10,000 (617 KB). These figures exclude network time and processing in the Learning function.

The two private tables store references, ratings, hints, dates and round metadata. The reader resolves Arabic and meanings from the QUL edition. Row policies restrict access to the signed-in owner and account deletion cascades to both tables. Changing Known status does not remove a review or change its schedule. Run `supabase test db supabase/tests/database/quran-vocabulary` against a clean local project to exercise the schedule, ownership and recovery rules.

## Migrating learning records

Build a reviewable mapping from the old index to the new index using canonical occurrences. Keep the original ownership, timestamp and origin on the source records until the new mapping has been validated. Apply the accepted mapping transactionally per owner and retain the old version for rollback. Record the source and destination versions and index checksums so a retry can detect an already applied migration.

- **Unchanged key.** Keep the learning record and its metadata. Advance the recorded version when the mapping is verified.
- **Rename.** Move to the single verified destination. If that destination already exists for the owner, apply the merge rule.
- **Merge.** Keep one destination record with the earliest learning timestamp and its associated origin. Use a stable record ID to break timestamp ties and retain source references in the migration audit.
- **Split.** Move an individual record only to the new key supported by its recorded original occurrence. A split alone never grants additional known words. If one old record has only ambiguous provenance, hold it for reconciliation.
- **Unresolved.** Keep the original record, version and provenance for reconciliation. Do not count a guessed replacement as known. Treat an unavailable index as a failed migration attempt and retry after recovery.

Review renamed, merged, split, and unresolved counts before applying the mapping. Verify that each destination learning record has proven source evidence and that no owner gained known vocabulary through a rule change alone.

## Publish the private library catalogue

The [manual preparation workflow](../../.github/workflows/quran-vocabulary-catalogue.yml) on `main` builds Foundation SQL from Content Sync and the QUL English export. It uploads a private SQL file for import. Apply it separately using the steps below. For local preparation, use the following inputs.

Build the catalogue from the same private contextual English export used by
learning, the pinned Quranic Arabic Corpus archive, and Quran Foundation
Uthmani word spellings from the reader's approved environment. The builder
uses the same occurrence and spelling comparison as word details. It stores
the meaning, verified roots and grammatical categories by occurrence. A
Foundation word without matching Corpus analysis has no verified root.
Missing Foundation data leaves the annotation temporarily unavailable.

Use Node 22.22.3 or 24 and `unzip`. Supply a word snapshot approved for hosted
storage. Quran Foundation documents Content Sync for offline Uthmani word
data. When using Content Sync, obtain and maintain the snapshot through that
service and refresh it at least every seven days when connectivity permits.
Each snapshot record supplies `chapter`, `verse`, `position` and `arabic` in
the top-level `words` array. Keep snapshots and executable SQL in private
storage with the matching Corpus notices. Confirm permission for storing and
serving the English export before provisioning hosted data. [Quran Foundation
Content Sync](https://api-docs.quran.foundation/docs/tutorials/content-sync/getting-started/) ·
[QUL English word-by-word licence entry](https://qul.tarteel.ai/resources/translation/english-word-by-word-translation?tab=licence)

```sh
node apps/prototype/scripts/vocabulary/library-catalogue.ts \
  /private/path/foundation-words.json \
  /private/path/english-wbw-translation.json \
  /private/path/vocabulary-catalogue.sql
```

The command refuses to overwrite existing output. It checks coverage against
the Corpus and creates a transaction that replaces the catalogue and its
revision. Keep the previous Foundation SQL artifact for rollback.

Prepare the optional QUL matching data from the pinned Mushaf pages and the
same Corpus archive. The command uses the vocabulary identity generator's
verified occurrence, aayah word count and spelling alignment. It writes
Corpus roots and grammatical categories by occurrence. Both modes read
English meanings and learning records from the same tables.

```sh
node apps/prototype/scripts/vocabulary/library-catalogue.ts \
  --qul /private/path/vocabulary-qul-annotations.sql
```

Keep the previous QUL SQL artifact separately from the Foundation artifact.
The QUL load replaces its rows and sets the revision in one transaction.
Replaying the Foundation SQL preserves the QUL rows. A Foundation catalogue
update invalidates both modes' continuations because they share meanings. A
QUL annotation update invalidates QUL continuations.

When the grammar rules change, rebuild both catalogues from the same revision
and republish them even if the source texts are unchanged. Deploying the
generator alone leaves the old categories in the database.

1. Apply the library search and grammar matching migrations. With an
   authorised Postgres connection, load the Foundation catalogue first,
   then load the QUL annotations.

   ```sh
   psql -X -v ON_ERROR_STOP=1 -f /private/path/vocabulary-catalogue.sql
   psql -X -v ON_ERROR_STOP=1 -f /private/path/vocabulary-qul-annotations.sql
   ```
2. Push the backend-only revision after the catalogue is ready. A push to
   `main` triggers the release workflow. Verify ordinal enumeration and
   private search with a signed-in test account while the previous browser
   client is live. Exercise a root search, a grouped continuation, and
   removal and undo.
3. Push the Prototype revision after the hosted backend check passes. Check
   the signed-in library on the hosted revision, including Load more, filters,
   groups, both Grammar matching modes, removal, undo and sign-out.
4. To roll back the backend, restore the previous Prototype client first and
   verify ordinal enumeration. To restore catalogue data, replay the last
   verified Foundation SQL for a Foundation rollback or the last verified QUL
   annotations SQL for a QUL rollback. Active continuations for affected
   searches must restart at the first page.

   If the first QUL import has no previous artifact, clear its published
   revision to make QUL matching unavailable until a verified import is ready.
   Quran.com matching remains available. The next QUL import replaces the
   annotation rows and publishes its revision.

   ```sql
   begin;
   lock table quran_vocabulary_private.library_catalogue in share row exclusive mode;
   update quran_vocabulary_private.library_catalogue
   set qul_revision = null
   where singleton;
   commit;
   ```

   These operations preserve existing learning records.
