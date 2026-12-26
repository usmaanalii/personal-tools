import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { importCorpus } from './corpus.ts'
import { readPinnedCorpus, sha256 } from './source.ts'
import { z } from 'zod'
import { occurrenceKey } from '@scratch-pages/api-contracts/quran-reading'
import {
  lookupMorphology,
  WordOccurrenceSchema,
} from 'edge-functions/quran-reader/morphology-data'

const ReferenceSchema = z.object({
  sourceUrl: z.url(),
  retrievedAt: z.string().datetime(),
  words: z.array(WordOccurrenceSchema),
})

async function prepareNoticesDirectory(outputDirectory: string) {
  await mkdir(outputDirectory, { recursive: true })

  if ((await readdir(outputDirectory)).some((name) => name !== 'NOTICE.txt'))
    throw new Error(
      'Move existing corpus assets out of the browser notices directory',
    )
}

export async function generateData({
  outputDirectory,
  sourceArchive,
  referenceFile,
  requirePublication = false,
  noticesOnly = false,
  publicationFile = fileURLToPath(
    new URL('../../data/quran/publication.json', import.meta.url),
  ),
}: {
  readonly outputDirectory: string
  readonly sourceArchive?: string
  readonly referenceFile?: string
  readonly requirePublication?: boolean
  readonly noticesOnly?: boolean
  readonly publicationFile?: string
}) {
  const publication = z
    .object({ permissionEvidence: z.string().trim().min(1).nullable() })
    .parse(JSON.parse(await readFile(publicationFile, 'utf8')))
  const distributionStatus =
    publication.permissionEvidence ??
    'Converted-data publication requires confirmation'
  if (requirePublication && !publication.permissionEvidence) {
    throw new Error(distributionStatus)
  }

  const { text, zipSha256 } = await readPinnedCorpus(sourceArchive)
  const referenceText = referenceFile
    ? await readFile(referenceFile, 'utf8')
    : null
  const reference = referenceText
    ? ReferenceSchema.parse(JSON.parse(referenceText))
    : null
  const result = importCorpus(text, reference?.words)

  if (noticesOnly) {
    await prepareNoticesDirectory(outputDirectory)
    await writeFile(join(outputDirectory, 'NOTICE.txt'), result.notices)
    return result.report
  }
  const references = Object.groupBy(reference?.words ?? [], occurrenceKey)
  const words = Object.values(result.chapters).flatMap((chapter) =>
    Object.entries(chapter.words).map(([key, word]) => {
      const occurrences = references[key] ?? []
      const occurrence = occurrences.length === 1 ? occurrences[0] : undefined
      return {
        key,
        chapter: chapter.chapter,
        verified: Boolean(occurrence && lookupMorphology(chapter, occurrence)),
        stems: word.segments
          .filter((segment) => segment.kind === 'stem')
          .map(({ root, lemma }) => ({ root, lemma })),
      }
    }),
  )
  const inventory = {
    version: 1,
    corpusSha256: zipSha256,
    referenceSha256: referenceText ? sha256(referenceText) : null,
    roots: [
      ...new Set(
        words.flatMap((word) =>
          word.stems.flatMap((stem) => (stem.root ? [stem.root] : [])),
        ),
      ),
    ].sort(),
    lemmas: [
      ...new Set(
        words.flatMap((word) =>
          word.stems.flatMap((stem) => (stem.lemma ? [stem.lemma] : [])),
        ),
      ),
    ].sort(),
    words,
  }
  await mkdir(join(outputDirectory, 'morphology'), { recursive: true })
  const chapters = await Promise.all(
    Object.values(result.chapters).map(async (chapter) => {
      const data = `${JSON.stringify(chapter)}\n`
      const path = `morphology/${chapter.chapter}.json`
      await writeFile(join(outputDirectory, path), data)
      return {
        chapter: chapter.chapter,
        path,
        sha256: sha256(data),
        words: Object.keys(chapter.words).length,
      }
    }),
  )
  const manifest = {
    version: 1,
    corpus: {
      version: '0.4',
      zipSha256,
      textSha256: sha256(text),
      source: 'https://corpus.quran.com/download/',
    },
    sources: [
      {
        name: 'Quranic Arabic Corpus',
        version: '0.4',
        copyright: 'Copyright (C) 2011 Kais Dukes',
        licence: 'GNU General Public License',
        url: 'https://corpus.quran.com/',
        terms: 'https://corpus.quran.com/download/',
      },
      {
        name: 'Tanzil Quran Text (Uthmani)',
        version: '1.0.2',
        copyright: 'Copyright (C) 2008-2009 Tanzil.info',
        licence: 'Creative Commons BY-ND 3.0 Unported',
        url: 'https://tanzil.info/',
        terms:
          'Original notices preserved in chapter assets and unchanged source ZIP',
      },
    ],
    distributionStatus,
    reference:
      reference && referenceText
        ? {
            sourceUrl: reference.sourceUrl,
            retrievedAt: reference.retrievedAt,
            sha256: sha256(referenceText),
          }
        : null,
    chapters,
  }
  await Promise.all([
    writeFile(join(outputDirectory, 'NOTICE.txt'), result.notices),
    writeFile(
      join(outputDirectory, 'manifest.json'),
      `${JSON.stringify(manifest, null, 2)}\n`,
    ),
    writeFile(
      join(outputDirectory, 'coverage.json'),
      `${JSON.stringify(result.report, null, 2)}\n`,
    ),
    writeFile(
      join(outputDirectory, 'lexicon-inventory.json'),
      `${JSON.stringify(inventory)}\n`,
    ),
  ])
  return result.report
}
