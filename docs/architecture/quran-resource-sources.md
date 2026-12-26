# Qur’an resource sources

This guide sets defaults for selecting resources across Qur’an applications. It is not a provider migration or evidence that a source is compatible, complete or licensed for a particular use. Select and record resources for each feature; the Mushaf renderer does not own independent enrichment.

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

Distinguish **missing** content from a **temporary failure** such as a timeout; provide a retry for a temporary failure where appropriate. An invalid or mismatched identity is an error, not a missing annotation. Required content fails explicitly when unavailable; independent optional enrichment can remain unavailable without suppressing valid content. Preserve ambiguous or conflicting analyses with their provenance. [#72](https://github.com/usmaanalii/personal-tools/issues/72) tracks proposed composition and source-specific outcomes; it is not an implemented contract by virtue of this guide.

For every selected resource record the provider, title, author or translator, edition, language, source URL, release or revision, retrieval date, and any transformation or mapping version. Carry attribution to the user where required and distinguish word and verse translators. Record licence terms and evidence for each intended use, including storage, caching, derivation and redistribution. Revalidate alignment, provenance and rights when the source or mapping changes.

## Resource inventory and delivery

This inventory describes selection options, not verified coverage or permission to publish.

| Resource                            | Origin and examples                                                                                                                                                                                        | Delivery and checks                                                                                                                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edition layout, glyphs and fonts    | QUL 1421H or Quran Foundation 1441H assets                                                                                                                                                                 | Deliver the matching edition set through the existing source adapter. Follow its source-specific integrity and hosting rules in the [Prototype README](../../apps/prototype/README.md#mushaf-reader). |
| Arabic, word and verse translations | QUL resources; Quran Foundation API content                                                                                                                                                                | Choose the preferred ecosystem when compatible and available. Validate identity, coverage, attribution and terms. API credentials remain server-side.                                                 |
| Morphology, roots and lemmas        | Independently selected annotated datasets, such as the [Qur’an data inventory](../../supabase/functions/quran-reader/assets/data/quran/README.md)                                                          | Import and serve only under applicable terms; validate occurrence alignment and retain source analyses.                                                                                               |
| Dictionaries                        | Independently selected dictionaries, such as [Lane](../../supabase/functions/quran-reader/assets/data/lane/README.md) and [Mufradāt](../../supabase/functions/quran-reader/assets/data/mufradat/README.md) | Preserve edition, attribution and lookup semantics; review the source-specific distribution terms.                                                                                                    |

Resource **origin** is the publisher and version of the content; **delivery** is how an application receives it. A pinned, downloaded QUL dataset may be transformed and served through our infrastructure if its terms permit the intended use. Alternatively, use an authorised provider API or a permitted local asset. Record the actual delivery location and version separately from the origin. Quran Foundation credentials stay in server-side secrets; clients use our authorised backend, not embedded credentials. See [function setup](../../supabase/functions/quran-reader/README.md).

## QUL word translation formats

The [English word-by-word translation resource](https://qul.tarteel.ai/resources/translation/english-word-by-word-translation) is available in JSON and SQLite. Check which formats each resource offers. A **gloss** is a short translation or explanation of a word in context. One gloss can cover two Arabic words. For example, this export stores “after what” for `بَعْدَ مَا` at the first word’s reference, leaving the second word without a separate gloss. [#180 verification](https://github.com/usmaanalii/personal-tools/issues/180#verification-report)

Compare each word-by-word export release with the selected Mushaf’s canonical word references. Exclude verse-end markers from word coverage counts. When a gloss spans two Mushaf words, preserve both references and leave the uncovered position without a gloss. Record the source revisions, archive checksums, and a link to the runnable audit in the issue evidence.

Keep three choices separate: **original format** is the downloaded source and its pinned version; **import format** is any validated intermediate representation and mapping; **runtime format** is what the application actually loads or queries. Preserve provenance through each conversion. Prefer JSON for a simple browser reference lookup when its size and rights are suitable. Evaluate SQLite for relational queries, search or offline use when those requirements justify its delivery and runtime costs; the original download does not dictate the runtime format.

Local development and validation may proceed while licensing is unconfirmed. Public redistribution of source data or derived assets requires evidence of permission for that specific use before publication. Do not infer permission from download access. Record the licence, attribution, caching and redistribution evidence alongside the format and alignment results.

The [vocabulary identities guide](quran-vocabulary-identities.md) describes private generation, lookup, and learning-record migration.

## Source-selection flow

Apply the rights gate for the intended use: unconfirmed licensing may proceed for local development and validation, while public redistribution requires permission evidence.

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
