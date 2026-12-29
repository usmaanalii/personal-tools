# Lane dictionary sources and matching

Rebuild and verify the expanded catalogue from the [Alpheios/Perseus Lane digitisation](https://github.com/alpheios-project/lan) at commit `7dd04e1182c13a4b0883978867d2a3b04616542a`.
The unchanged source archive is `source/lane-7dd04e1.tar.gz`.
Its SHA-256 is `633b60ec3dbccb8c5214dcb0dcdfb5979f26610789093dc18c32780ce2bb6b05`.

Lexicon entries come from `db/lexica/ara/lan/*.xml`.
The source index is `db/indexes/ara-lan-index.xml`, whose SHA-256 is `f96508d055b2abe0341f37b9aa6658d32970a57cb02d828f1712b8dec07b2584`.
The index contains several spellings for an entry. Its normalised search keys do not establish a verified match for a Quran occurrence.

## Attribution and licence

Edward William Lane, _An Arabic-English Lexicon_, London: Williams and Norgate, 1863.
Original digitisation: Perseus Digital Library at Tufts University, supported by the U.S. Department of Education and the Max Planck Society.
Digitisation corrections: Alpheios Project, Ltd.
The source README specifies [CC BY-SA 3.0 United States](https://creativecommons.org/licenses/by-sa/3.0/us/).

The archive preserves the original README.
Generated `NOTICE.txt` reproduces it and identifies the adaptation.
The structured dictionary data and lookup mappings are distributed under the same CC BY-SA terms.
The adaptation retains text, Arabic language spans, emphasis, forms, sense boundaries and source page markers.
Only page numbers actually present in the selected XML are displayed.
Source abbreviations and textual cross-references remain verbatim; no page numbers or definitions are supplied from inference.

## Matching and coverage

The expanded catalogue derives exact root-group associations from all pinned XML files.
Each admitted `(entry ID, headword)` must also occur in the source index.
For example, the unrelated قبس occurrence of `n42477` is excluded because its headword conflicts with the index.
Exact source headwords also supply rootless lemma associations, including فِى and لَا.
Reviewed lemma overrides still take precedence, including empty overrides.
The importer compares vocalised spelling variants for retrieval, including wasla, dagger alif, final marks and weak or doubled roots. It indexes fallback lemma candidates when the root group is missing. Where an exact heading competes with a citation in the requested root group, both remain available. Cross-references stay in the original text.
The generated catalogue contains 19,415 entries associated with 1,258 raw QAC roots and 645 lemma keys.
Unresolved keys remain in the offline report.

[The original mappings](mappings.json) preserve these inspected examples and lemma exceptions. The unexpanded import reproduces the eight-entry baseline for comparison.

| Corpus key | Matching policy                                | Lane entries           |
| ---------- | ---------------------------------------------- | ---------------------- |
| Root سمو   | Source root group; name lemma takes precedence | n20811, n20831         |
| Root رحم   | Verb and two divine epithets remain distinct   | n15076, n15091, n15096 |
| Root حمد   | Verb and noun remain distinct                  | n9032, n9039           |
| Lemma ٱسْم  | Explicit match to اِسْمٌ under سمو                | n20831                 |
| Lemma ٱللَّه | Explicit match to اللّٰهُ under اله               | n1123                  |

The name exception prevents بِسْمِ from matching Lane's بسم entries about smiling.
The Allah lemma selects its entry without choosing a contextual sense from other deity-related entries.
Lemma mappings take precedence over root mappings, including an explicitly empty lemma mapping.
Requests use exact catalogue keys. Within a root group, the reader moves likely citations for the lemma onto the first page before slicing the results. The ordering preserves membership and stays consistent across pages. Rebuild Lane and the coverage index together when the import rules change.

The [word operation](../../../word-composition.ts) derives lookup keys from verified stems. Standalone lookups accept exact keys. Neither path infers a contextual sense or establishes historical etymology.

### Match provenance (#45)

The v3 Lane collection includes `match` on each successfully loaded result:

- `{ "kind": "lemma", "key": "ٱسْم" }` identifies a catalogue lemma selection. The reader checks the headword against the stem before showing **Lemma match**. Unverified candidates show **Unconfirmed spelling**.
- `{ "kind": "root", "key": "كتب" }` identifies membership in the source group associated with that exact root. The reader labels it **Related to root**.

The reader checks the vocalised lemma, root, part of speech and printed verb number. Proper names need an exact root and retain their article. **Reading match** can apply to several entries. If no reading matches, **Related verb form** identifies a partially marked or inflected heading supported by the exact root and verb number. All senses remain available.

Keep the same selection across continuations. A failed entry can retain its ID and match basis for retry. Show **Match basis unavailable** when the server omits provenance. Keep the original headword, entry ID and source XML link together.

## Reproducible import

Use Python 3 with its standard library and install workspace dependencies from the repository root.
Normal imports are offline and reject a changed source archive.

```sh
pnpm --filter edge-functions lane:data
pnpm --filter edge-functions lane:data --output /tmp/lane-data
pnpm --filter prototype lane:data --notices-only
```

The full import defaults to `supabase/functions/quran-reader/lane-data/`.
It produces the legacy `index.json` and `lane/{entryId}.json`, an expanded `catalogue.json`, compressed `packs/*.json.gz`, `coverage.json`, `manifest.json` and `NOTICE.txt`.
Packs contain at most 32 entries and use deterministic gzip bytes.
The catalogue maps each stable entry ID to its pack.
The pnpm command enables `--expanded`; direct Python invocation without that option reproduces the original mapping set for compatibility checks.
The manifest records the pinned commit, archive checksum, licence and individual output checksums.
Imports validate IDs against both the source index and lexicon XML, validate root-group membership, and remove stale generated entries.
The `--source` and `--mappings` options allow explicit input checks; changing the source requires reviewing and updating its checksum pin.

App development and builds use `--notices-only`.
Its default browser output is `public/quran-lexicons/NOTICE.txt`; it rejects other files in that directory.
Full dictionary assets belong only in the function bundle.
No source download, dictionary table, Storage bucket or additional npm package is needed.

`coverage.json` audits all 77,429 QAC word identities before applying source associations.
Its `sourceOnly` counts use raw source keys, including words without occurrence verification.
Its `verified` and `baqarah` counts use the pinned Quran Foundation chapters 1–2 reference and the actual morphology occurrence check.
The expanded set associates 3,105 of 5,221 verified Al-Baqarah words, compared with 279 at baseline.
These counts do not prove live full-Quran alignment or contextual senses.
The report includes all unresolved root/lemma keys and a per-word audit, including rootless and keyless stems.
Keep reports out of the deployed bundle.

## Verify delivery

Follow [Reader release checks](../../../README.md#verification-and-release) for all four bundles. Compare name and Allah overrides, distinct mercy entries, no match, unresolved morphology, partial failures and a multi-page group against the generated data. Test [word details](../../../../../../docs/prototype/reader.md#inspect-a-word) separately from the standalone route. Local Deno and browser checks cannot establish hosted bundle inclusion.
