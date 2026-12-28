# Qur’an resource sources

Choose a text, translation or dictionary for a feature and check alignment and permission before publication. The renderer owns the printed page. Select enrichment separately.

## Source selection

| Selected Mushaf  | Preferred ecosystem                                                  | Scope of the default                                                                            |
| ---------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| QUL Mushaf       | [Qur’anic Universal Library (QUL)](https://qul.tarteel.ai/resources) | Prefer compatible, available QUL Arabic text, word-by-word and verse translations.              |
| Quran.com Mushaf | [Quran Foundation API](https://api-docs.quran.foundation/)           | Prefer compatible, available Quran Foundation Arabic text, word-by-word and verse translations. |

These are defaults, not exclusive provider requirements. A feature may explicitly select a compatible translation, morphology, root, lemma or dictionary from another provider. Record the selection and validate its alignment and rights before use. Unavailable content must not be silently replaced with a different or incompatible source. Selection of a source for reading does not imply permission to cache or redistribute it.

## Editions and independent enrichment

Edition-bound page layout, line membership, glyph strings and their matching page fonts form a set. Keep each set paired with its own edition; do not substitute a font, glyph or layout from another edition. The existing `MushafSource` identifies the edition and delivery location, and the renderer checks the page font against the data's expected digest before displaying glyphs. See the [Mushaf Reader and source documentation](../../apps/prototype/README.md#mushaf-reader). A digest verifies the expected pairing, not the source's licensing or linguistic compatibility. Page numbers and line membership can differ between editions.

Translations, morphology, roots, lemmas and dictionaries are independently selected resources, not assets of a page font or renderer. Link them through a validated canonical occurrence, not a printed page number. A valid shared reference alone does not prove that spellings or segmentation match. Preserve each source's text and analysis; do not force a match or silently merge disagreements.

## Alignment and outcomes

Identify a word by one-based `chapter:verse:position` within a verse. Validate the chapter and verse, the position, and the returned occurrence against the selected reference. Compare source spelling, orthography and segmentation, including cases where one source splits or joins words differently. Document the evidence and any explicit mapping; do not assume the same position means the same word across datasets. Resolve mismatches or mark the enrichment unavailable rather than assigning it to another word. [#180](https://github.com/usmaanalii/personal-tools/issues/180) owns the bounded investigation of alignment, coverage, formats, compatibility and permissions.

Before removing a character that looks decorative, check what it carries in the pinned text. In QUL at `26:176:3` and `38:13:5`, [tatweel](../../GLOSSARY.md#language) is the written seat for a hamzah. Removing it changes where the hamzah attaches. Preserve that seat, and keep the baseline spelling when a proposed article removal would leave the word starting with a mark rather than a letter. Add regression cases from the source for both the intended merge and a nearby spelling that must stay distinct. [#181](https://github.com/usmaanalii/personal-tools/issues/181)

Distinguish **missing** content from a **temporary failure** such as a timeout; provide a retry for a temporary failure where appropriate. An invalid or mismatched identity is an error, not a missing annotation. Required content fails explicitly when unavailable; independent optional enrichment can remain unavailable without suppressing valid content. Preserve ambiguous or conflicting analyses with their provenance. See [current source outcomes](reader-sources.md#word-availability).

For every selected resource record the provider, title, author or translator, edition, language, source URL, release or revision, retrieval date, and any transformation or mapping version. Carry attribution to the user where required and distinguish word and verse translators. Record licence terms and evidence for each intended use, including storage, caching, derivation and redistribution. Revalidate alignment, provenance and rights when the source or mapping changes.

## Resource inventory and delivery

This inventory describes selection options, not verified coverage or permission to publish.

| Resource                            | Origin and examples                                                                                                                                                                                        | Delivery and checks                                                                                                                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edition layout, glyphs and fonts    | QUL 1405H, QUL 1421H or Quran Foundation 1441H assets                                                                                                                                                      | Deliver the matching edition set through the existing source adapter. Follow its source-specific integrity and hosting rules in the [Prototype README](../../apps/prototype/README.md#mushaf-reader). |
| Arabic, word and verse translations | QUL resources; Quran Foundation API content                                                                                                                                                                | Choose the preferred ecosystem when compatible and available. Validate identity, coverage, attribution and terms. API credentials remain server-side.                                                 |
| Morphology, roots and lemmas        | Independently selected annotated datasets, such as the [Qur’an data inventory](../../supabase/functions/quran-reader/assets/data/quran/README.md)                                                          | Import and serve only under applicable terms; validate occurrence alignment and retain source analyses.                                                                                               |
| Dictionaries                        | Independently selected dictionaries, such as [Lane](../../supabase/functions/quran-reader/assets/data/lane/README.md) and [Mufradāt](../../supabase/functions/quran-reader/assets/data/mufradat/README.md) | Preserve edition, attribution and lookup semantics; review the source-specific distribution terms.                                                                                                    |

Resource **origin** is the publisher and version of the content; **delivery** is how an application receives it. A pinned, downloaded QUL dataset may be transformed and served through our infrastructure if its terms permit the intended use. Alternatively, use an authorised provider API or a permitted local asset. Record the actual delivery location and version separately from the origin. Quran Foundation credentials stay in server-side secrets; clients use our authorised backend, not embedded credentials. See [function setup](../../supabase/functions/quran-reader/README.md).

## Hans Wehr in Quran Translation & Grammar

The [fourth edition](https://www.harrassowitz-verlag.de/titel_2675.ahtml) of Hans Wehr’s _A Dictionary of Modern Written Arabic_ is an Arabic–English dictionary edited by J. Milton Cowan (Harrassowitz, 1979, ISBN 978-3-447-02002-2). [Arabic Almanac 6.1](https://ejtaal.net/aa/readme.html) hosts scans identified as the fourth edition. Its [index credits](https://github.com/ejtaal/mr/blob/master/README.rst) name Abd Shomad for this edition. The site uses Mawrid Reader 3.1. Its GPL notice covers the code. We found no grant to redistribute the dictionary text or scans.

### Source review, 27 December 2026

| Candidate                                                                                                                                           | Finding                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Arabic Almanac](https://ejtaal.net/aa/#bwq=smw)                                                                                                    | Its documented `#bwq` links open near a root and let readers inspect neighbouring pages. The host controls availability, page order and image quality.                                                             |
| [Hans Wehr Dictionary app](https://github.com/GibreelAbdullah/HansWehrDictionary)                                                                   | The app supports SQLite and Quran references. Its repository did not establish permission for us to republish the entries.                                                                                         |
| [FODT parser](https://github.com/muhammad-abdurrahman/hans-wehr-fodt-parser)                                                                        | The parser has an MIT licence. The [companion app](https://github.com/jamalosman/hanswehr-app) reports extraction problems. Neither establishes the edition and redistribution rights needed for a bundled import. |
| [Arabic wordlists](https://github.com/a3f/arabic-wordlists) and [derived SQLite and YAML](https://github.com/Condiolov/hans-wehr-arabic-dictionary) | Both trace back to the same text. Converting the format supplies no independent evidence of accuracy or publication rights.                                                                                        |

The [reader](../../apps/prototype/quran/word-hans-wehr.tsx) takes distinct stem roots in order from verified Quranic Arabic Corpus 0.4 morphology. It converts each letter to the host’s Buckwalter query alphabet. For example, بِسْمِ at `1:1:1` searches for سمو (`smw`). Searching the surface letters بسم would lead to a different root. A lemma alone cannot trigger a search. An unsupported letter prevents a partial query.

All 1,642 distinct raw root strings in the [pinned corpus](../../supabase/functions/quran-reader/assets/data/quran/README.md) round-tripped through the corpus letter table and the reader’s query mapping during review. This checks spelling only. Arabic Almanac indexes pages, so a lookup cannot confirm an entry or a contextual sense. Keep it out of the indexed coverage counts.

The site opens the Arabic Almanac scan only on request. Recheck the host’s query format and edition if the service changes. No scan or transcription ships in the static assets.

### Private Supabase lookup

The [migration](../../supabase/migrations/20261228075214_quran_reader_hans_wehr.sql) gives signed-in readers read-only access to their own entries. The invoker function `quran_reader_hans_wehr_lookup(lemma, root)` applies the same row policies as direct reads. A null result means the account has no dictionary. An empty list means the account has a dictionary with no matching entry. Guests use the scan without making this request.

For an authorised import, verify the SQLite checksum below and the confirmed account UUID in Supabase Auth. With Node 24, open the file read-only with `node:sqlite` and call [buildHansWehrCopy](../../apps/prototype/scripts/hans-wehr.ts) with the database and UUID. Pipe its output directly to PostgreSQL text `COPY public.quran_reader_hans_wehr (owner_id, id, word, definition, spelling, family) FROM STDIN` in a transaction. Check the owner’s count against the source, verify another account sees zero rows and keep the export out of logs and Git.

Account deletion removes the associated rows. To revoke the dictionary alone, delete rows for that specific owner UUID and verify that the lookup returns null. [#271](https://github.com/usmaanalii/personal-tools/issues/271) tracks private hosting and public distribution separately. Publisher approval remains unconfirmed.

### Local transcription

The [private preview](../prototype/reader.md#local-hans-wehr-preview) reads the SQLite file from [Gibreel Abdullah’s v2.16.2 release](https://github.com/GibreelAbdullah/HansWehrDictionary/releases/tag/v2.16.2). The reviewed file has SHA-256 `4e58d048157d0efc826948805cc908e8aa23d3fbdc0fc85b1bdea793c8ab81d2`. The [developer reports OCR errors](https://play.google.com/store/apps/details?id=com.muslimtechnet.hanswehr). We have not verified the edition or completeness against print. Keep the file outside the repository. [Issue #271](https://github.com/usmaanalii/personal-tools/issues/271) tracks permission to publish the text.

On 28 December 2026, looking up each of the 24,799 database rows by its headword returned the same ID and definition after removing bold tags. Eight rows pointed to a parent that was not a root. They remain available by headword. The lookup uses the reader’s stem lemmas and roots, expands superscript alif and applies the study search spelling rules. A headword match indicates a spelling match. Other entries under a matching dictionary root appear in source order. Neither establishes the intended sense in an aayah.

## QUL word translation formats

The [English word-by-word translation resource](https://qul.tarteel.ai/resources/translation/english-word-by-word-translation) is available in JSON and SQLite. Check which formats each resource offers. A **gloss** is a short translation or explanation of a word in context. One gloss can cover two Arabic words. For example, this export stores “after what” for `بَعْدَ مَا` at the first word’s reference, leaving the second word without a separate gloss. [#180 verification](https://github.com/usmaanalii/personal-tools/issues/180#verification-report)

Compare each word-by-word export release with the selected Mushaf’s canonical word references. Exclude verse-end markers from word coverage counts. When a gloss spans two Mushaf words, preserve both references and leave the uncovered position without a gloss. Record the source revisions, archive checksums, and a link to the runnable audit in the issue evidence.

Keep three choices separate: **original format** is the downloaded source and its pinned version; **import format** is any validated intermediate representation and mapping; **runtime format** is what the application actually loads or queries. Preserve provenance through each conversion. Prefer JSON for a simple browser reference lookup when its size and rights are suitable. Evaluate SQLite for relational queries, search or offline use when those requirements justify its delivery and runtime costs; the original download does not dictate the runtime format.

Local development and validation may proceed while licensing is unconfirmed. Public redistribution of source data or derived assets requires evidence of permission for that specific use before publication. Do not infer permission from download access. Record the licence, attribution, caching and redistribution evidence alongside the format and alignment results.

The [vocabulary identities guide](quran-vocabulary-identities.md) describes private generation, lookup, and learning-record migration.

## Source-selection flow

![Source selection: choose the Mushaf edition and its paired layout, glyphs and font; select compatible independent enrichment, validate alignment and rights, then choose delivery. Missing content and temporary failures remain explicit.](../images/quran-resource-selection.png)

<details>
<summary>Editable Mermaid source</summary>

```mermaid
flowchart TD
  A[Select Mushaf edition] --> B[Keep its layout, glyphs and font paired]
  A --> C{Preferred resource ecosystem}
  C -->|QUL Mushaf| D[QUL resources]
  C -->|Quran.com Mushaf| E[Quran Foundation API]
  D --> F[Select available compatible content]
  E --> F
  X[Explicit cross-provider enrichment] --> F
  F --> G[Validate occurrence, spelling and segmentation]
  G --> H{Compatible and rights gate met?}
  H -->|Yes| I[Record provenance and choose delivery]
  H -->|No or unresolved| J[Do not substitute; investigate or report unavailable]
  I --> K[Report missing and temporary failures distinctly]
```

</details>

Keep the Mermaid and [Graphviz source](../images/quran-resource-selection.dot) in sync. From the repository root, regenerate the fallback with `dot -Tpng -Gdpi=140 docs/images/quran-resource-selection.dot -o docs/images/quran-resource-selection.png`.
