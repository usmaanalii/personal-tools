import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { importCorpus } from './corpus.ts'
import { readPinnedCorpus, sha256 } from './source.ts'
import { wordComparisonKey } from '../../../../supabase/functions/quran-reader/coverage.ts'

const output = process.argv[2]
if (!output) {
  throw new Error('Provide a private output directory for the coverage index.')
}

const { text } = await readPinnedCorpus(
  undefined,
  'Corpus source checksum mismatch',
)
const { chapters, notices } = importCorpus(text)
const words = Object.create(null)
const roots = Object.create(null)

for (const chapter of Object.values(chapters)) {
  for (const [identity, word] of Object.entries(chapter.words)) {
    const [, verse, position] = identity.split(':').map(Number)
    const analyses = word.segments.flatMap((segment) => {
      if (segment.kind !== 'stem') return []
      const lemmaVariant = /(?:^|\|)LEM:[^|]*?(\d+)(?:\||$)/.exec(
        segment.rawFeatures,
      )?.[1]
      return [
        {
          segment: Number(segment.id.split(':').at(-1)),
          root: segment.root,
          lemma: segment.lemma,
          ...(lemmaVariant ? { lemmaVariant } : {}),
        },
      ]
    })
    const key = wordComparisonKey(word.arabic)
    words[key] ??= []
    words[key].push({
      chapter: chapter.chapter,
      verse,
      position,
      spelling: word.arabic,
      analyses,
    })
    for (const root of new Set(
      analyses.flatMap((analysis) => (analysis.root ? [analysis.root] : [])),
    )) {
      roots[root] = (roots[root] ?? 0) + 1
    }
  }
}

const compressed = gzipSync(JSON.stringify({ words, roots }))
await mkdir(output, { recursive: true })
await writeFile(join(output, 'index.json.gz'), compressed)
await writeFile(join(output, 'NOTICE.txt'), notices)
await writeFile(
  join(output, 'manifest.json'),
  `${JSON.stringify({ sha256: sha256(compressed) })}\n`,
)
