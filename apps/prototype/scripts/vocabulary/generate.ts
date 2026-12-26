import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  VocabularyArabicKeySchema,
  vocabularyIdentityVersion,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import {
  readPinnedCorpus,
  sha256,
} from 'edge-functions/quran-reader/assets/source'
import { morphologyIdentity } from './identity.ts'
import {
  alignMushafToCorpus,
  mushafRevision,
  orderedMushafPageDigestsSha256,
  readMushaf,
} from './mushaf-alignment.ts'

const privateDirectory = fileURLToPath(
  new URL('../../data/quran/vocabulary-private/', import.meta.url),
)

const json = (value: unknown) => `${JSON.stringify(value)}\n`

export async function generateVocabulary(
  output = join(privateDirectory, 'v1'),
) {
  const [source, mushaf] = await Promise.all([readPinnedCorpus(), readMushaf()])
  const corpus = importCorpus(source.text)
  const trace = alignMushafToCorpus(mushaf, corpus).map(
    ({ occurrence, sourceText, baseline, morphology, alignment }) => {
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
    },
  )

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
    const unverified =
      rewritten.length &&
      candidates.some(({ alignment }) => alignment !== 'verified')
    const reasons = [
      ...(signatures.size > 1 ? ['different_analyses'] : []),
      ...(unverified ? ['unverified_spelling'] : []),
    ]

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
        orderedPageDigestsSha256: orderedMushafPageDigestsSha256,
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
