import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  VocabularyArabicKeySchema,
  VocabularyOccurrenceSchema,
  vocabularyIdentityVersion,
} from '../../../../packages/api-contracts/src/quran-vocabulary.ts'
import { importCorpus } from '../quran-data/corpus.ts'
import { readPinnedCorpus, sha256 } from '../quran-data/source.ts'
import { morphologyIdentity, normalizeArabic } from './identity.ts'

const mushafRevision = '509df641b97e5a570209cf0d2288594fe9decab2'
const mushafSha256 =
  'f881d578c194160f33b60e725f341b91778692c6e85546d48fa5079bbb561cfe'
const mushafDirectory = new URL('../../public/qul/', import.meta.url)
const privateDirectory = fileURLToPath(
  new URL('../../data/quran/vocabulary-private/', import.meta.url),
)

type PageToken = { ref: string | null; text: string }
type Page = { page: number; lines: { tokens?: PageToken[] }[] }

async function readMushaf() {
  const words = new Map<string, string>()
  const verseSizes = new Map<string, number>()
  const digests: Buffer[] = []
  for (let number = 1; number <= 604; number++) {
    const bytes = await readFile(new URL(`p${number}.json`, mushafDirectory))
    digests.push(Buffer.from(sha256(bytes), 'hex'))
    const page: Page = JSON.parse(bytes.toString('utf8'))
    if (page.page !== number)
      throw new Error(`Unexpected Mushaf page ${number}`)
    for (const { tokens = [] } of page.lines) {
      for (const { ref, text } of tokens) {
        if (ref === null) continue
        const occurrence = VocabularyOccurrenceSchema.parse(ref)
        const verse = verseOf(occurrence)
        const position = (verseSizes.get(verse) ?? 0) + 1
        if (words.has(occurrence) || occurrence !== `${verse}:${position}`) {
          throw new Error(`Unexpected Mushaf occurrence ${occurrence}`)
        }
        words.set(occurrence, text)
        verseSizes.set(verse, position)
      }
    }
  }
  if (
    sha256(Buffer.concat(digests)) !== mushafSha256 ||
    words.size !== 77432 ||
    verseSizes.size !== 6236
  ) {
    throw new Error('Mushaf source differs from the pinned QUL edition')
  }
  return { words, verseSizes }
}

const verseOf = (ref: string) => ref.slice(0, ref.lastIndexOf(':'))
const json = (value: unknown) => `${JSON.stringify(value)}\n`

export async function generateVocabulary(
  output = join(privateDirectory, 'v1'),
) {
  const [source, mushaf] = await Promise.all([readPinnedCorpus(), readMushaf()])
  const corpus = importCorpus(source.text)
  const corpusWords = new Map(
    Object.values(corpus.chapters).flatMap(({ words }) =>
      Object.entries(words),
    ),
  )
  const corpusVerseSizes = new Map<string, number>()
  for (const ref of corpusWords.keys()) {
    const verse = verseOf(ref)
    corpusVerseSizes.set(verse, (corpusVerseSizes.get(verse) ?? 0) + 1)
  }

  const trace = [...mushaf.words].map(([occurrence, sourceText]) => {
    const baseline = normalizeArabic(sourceText)
    const morphology = corpusWords.get(occurrence)
    const verse = verseOf(occurrence)
    const alignment = !morphology
      ? 'missing'
      : corpusVerseSizes.get(verse) !== mushaf.verseSizes.get(verse)
        ? 'segmentation_mismatch'
        : normalizeArabic(morphology.arabic) === baseline
          ? 'verified'
          : 'spelling_mismatch'
    const proposal =
      morphology && alignment === 'verified'
        ? morphologyIdentity(morphology.segments, baseline)
        : { key: baseline, rules: [], signature: '' }
    return {
      occurrence,
      sourceText,
      baseline,
      alignment,
      proposal,
      corpus: morphology && {
        text: morphology.arabic,
        segments: morphology.segments.map(({ id, form, rawFeatures }) => ({
          id,
          form,
          rawFeatures,
        })),
      },
    }
  })

  // Check proposed destinations against both projected and original spellings, including
  // entries that may fall back to their baseline after another proposal is rejected.
  const byProposal = Object.groupBy(trace, (word) => word.proposal.key)
  const byBaseline = Object.groupBy(trace, (word) => word.baseline)
  const collisions = Object.entries(byProposal).flatMap(([key, group = []]) => {
    const rewritten = group.filter((word) => word.baseline !== key)
    const candidates = [...new Set([...group, ...(byBaseline[key] ?? [])])]
    const signatures = new Set(
      candidates.map(({ proposal }) => proposal.signature).filter(Boolean),
    )
    const reasons = []
    if (signatures.size > 1) reasons.push('different_analyses')
    if (
      rewritten.length &&
      candidates.some(({ alignment }) => alignment !== 'verified')
    )
      reasons.push('unverified_spelling')
    return reasons.length
      ? [
          {
            key,
            reasons,
            occurrences: candidates.map(({ occurrence }) => occurrence),
          },
        ]
      : []
  })
  const contested = new Set(collisions.map(({ key }) => key))

  const entries = trace.map(({ proposal, baseline, ...word }) => {
    const proposed = VocabularyArabicKeySchema.safeParse(proposal.key)
    const key =
      proposed.success && !contested.has(proposed.data)
        ? proposed.data
        : (VocabularyArabicKeySchema.safeParse(baseline).data ?? null)
    return {
      ...word,
      baseline,
      key,
      proposedKey: proposal.key,
      rules: key !== baseline && key !== null ? proposal.rules : [],
    }
  })
  const groups = Object.groupBy(
    entries.filter(({ key }) => key !== null),
    ({ key }) => key ?? '',
  )
  const merges = Object.entries(groups).flatMap(([key, group = []]) =>
    new Set(group.map(({ baseline }) => baseline)).size > 1
      ? [{ key, occurrences: group.map(({ occurrence }) => occurrence) }]
      : [],
  )
  const unresolved = entries
    .filter(({ key }) => key === null)
    .map(({ occurrence }) => occurrence)
  const summary = {
    occurrences: entries.length,
    verified: entries.filter(({ alignment }) => alignment === 'verified')
      .length,
    rewritten: entries.filter(({ rules }) => rules.length).length,
    mergedGroups: merges.length,
    unresolved: unresolved.length,
    potentialCollisions: collisions.length,
  }
  const index = json({
    identityVersion: vocabularyIdentityVersion,
    entries: Object.fromEntries(
      entries.map(({ occurrence, key }) => [occurrence, key]),
    ),
  })
  const manifest = {
    identityVersion: vocabularyIdentityVersion,
    publication: 'private',
    indexSha256: sha256(index),
    summary,
    sources: {
      mushaf: {
        title: 'QUL QCF V2 1421H Mushaf',
        url: 'https://qul.tarteel.ai/',
        revision: mushafRevision,
        orderedPageDigestsSha256: mushafSha256,
      },
      corpus: {
        title: 'Quranic Arabic Corpus, Kais Dukes',
        url: 'https://corpus.quran.com/download/',
        revision: '0.4',
        zipSha256: source.zipSha256,
        textSha256: sha256(source.text),
        notice: 'NOTICE.txt',
      },
    },
  }

  // Only write to a fresh directory. The manifest is the completion marker.
  await mkdir(output, { recursive: true, mode: 0o700 })
  for (const [file, contents] of Object.entries({
    'index.json': index,
    'trace.json': json(entries),
    'report.json': json({ summary, merges, unresolved, collisions }),
    'NOTICE.txt': corpus.notices,
    'manifest.json': json(manifest),
  })) {
    await writeFile(join(output, file), contents, { flag: 'wx', mode: 0o600 })
  }
  return summary
}

if (import.meta.main) {
  console.log(await generateVocabulary())
}
