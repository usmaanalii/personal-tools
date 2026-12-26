# How Reader combines sources

Use this guide to diagnose a missing search hit, annotation or dictionary entry. For HTTP inputs and responses see [Reader v3](edge-function-contracts.md#quran-reader-v3). For time limits see [deadlines and cancellation](../../supabase/functions/quran-reader/README.md#deadlines-and-cancellation).

## Search

[Search](../../supabase/functions/quran-reader/search.ts) ranks references. Content supplies chapter names, Uthmani text and translation 85 because Search snippets do not reliably identify the translation. English uses advanced mode. Arabic uses Quran-only quick mode with both page limits set to 20 and maps `ضيزا` to `ضيزى`.

Each results page uses one Search request, one chapter catalogue request and one Content request per readable hit, excluding OAuth and retries. [The range trial](https://github.com/usmaanalii/personal-tools/issues/97) found that batching could fetch extra verses and gave mixed latency results. Keep individual lookups unless new measurements justify the change.

The catalogue limits which results are readable. A limited page can be empty and still have a continuation. Only return `matchingAyahs` for complete Quran-only Arabic coverage with a consistent total. Remove duplicate and non-verse hits per page. Check both plain Search text and text stripped of `<em>` markers against the canonical text. Discard highlights that split a word or fail validation.

## Word availability

[Verse mapping](../../supabase/functions/quran-reader/verse-page.ts) rejects conflicting verse or page identities. Duplicate positions, invalid word data or a reference to another verse discard that verse's words while preserving the text. End markers are excluded. A direct word request checks coordinates and any supplied NFC spelling. Verify another edition's alignment separately before showing a gloss.

[Morphology](../../supabase/functions/quran-reader/morphology.ts) matches chapter, verse, position and spelling after NFC and presentation-tatweel removal only. Keep diacritics and stop symbols. The [bundled reader](../../supabase/functions/quran-reader/bundled-morphology.ts) checks hashes and sizes before using a chapter. A mismatch in the word gives `unavailable`. A read, validation or deadline failure gives `temporarily_unavailable`.

`include=words` skips enrichment. Grammar exposes Corpus segments. Dictionary selectors use Corpus keys internally. Missing availability means unknown.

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

## Dictionary reads

[Word composition](../../supabase/functions/quran-reader/word-composition.ts) reads morphology once, then selects one lookup per requested dictionary. Start at lookup zero, follow its cursor and advance the lookup only when the page sequence ends. A missing analysis yields `unknown`, a temporary failure yields `temporarily_unavailable` and an analysis without a usable key yields `missing`.

Verse hints use indexes only. Each worker shares checksum-verified index loads with article reads. A hint can time out while an article continues waiting. Retry a failed load on a later request. Each dictionary caches up to 256 validated articles and evicts the earliest insertion at capacity.

For a stalled standalone read, check that [Lane returns 503 or Mufradāt reports a temporarily unavailable page](../../supabase/functions/quran-reader/dictionary-http.ts) before releasing the read. A failed Lane item can retain its ID alongside successful entries.

Before expanding a cache, compare the parsed heap and temporary allocation needs with the worker budget. Calculate whether the pinned data, rate limit and worker lifetime permit a full-cache test. Report actual occupancy for partial runs. [Bundle audit](https://github.com/usmaanalii/personal-tools/issues/137#issuecomment-7656231375) · [Benchmarks](../../scripts/quran/README.md)
