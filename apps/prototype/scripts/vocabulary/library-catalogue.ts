import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { occurrenceKey } from '@scratch-pages/api-contracts/quran-reading'
import {
  VocabularyOccurrenceSchema,
  type VocabularyLibraryQuery,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import {
  lookupMorphology,
  WordOccurrenceSchema,
  type WordOccurrence,
} from 'edge-functions/quran-reader/morphology-data'
import { z } from 'zod'
import { resolveQuranCredentials } from '../../../../supabase/functions/quran-reader/environment.ts'
import { createQuranFoundation } from '../../../../supabase/functions/quran-reader/quran-foundation.ts'
import { importCorpus } from '../quran-data/corpus.ts'
import { readPinnedCorpus, sha256 } from '../quran-data/source.ts'

const grammarTags = {
  noun: /(?:noun|adjective|adverb)$/i,
  verb: /^Verb$/,
  particle: /(?:particle|preposition|conjunction|determiner| lam)$/i,
}

type Grammar = NonNullable<VocabularyLibraryQuery['grammar']>
const grammarTypes: readonly Grammar[] = ['noun', 'verb', 'particle']

export async function readFoundationWords(
  source: Pick<
    ReturnType<typeof createQuranFoundation>,
    'readChapters' | 'readVersePage'
  >,
) {
  const { chapters } = await source.readChapters()
  const words: WordOccurrence[] = []

  for (const chapter of chapters) {
    let page: number | null = 1
    let expectedVerse = 1

    while (page !== null) {
      const batch = await source.readVersePage(
        chapter.id,
        page,
        AbortSignal.timeout(20_000),
      )

      for (const verse of batch.verses) {
        if (verse.number !== expectedVerse || !verse.words?.length) {
          throw new Error(
            `Foundation snapshot has incomplete words for ${chapter.id}:${expectedVerse}`,
          )
        }

        words.push(...WordOccurrenceSchema.array().parse(verse.words))
        expectedVerse += 1
      }

      page = batch.nextPage
    }

    if (expectedVerse !== chapter.verses + 1) {
      throw new Error(
        `Foundation snapshot has an incomplete chapter ${chapter.id}`,
      )
    }
  }

  return words
}

export function buildLibraryCatalogueRows(
  words: readonly WordOccurrence[],
  meanings: Readonly<Record<string, string>>,
  corpus: ReturnType<typeof importCorpus>,
) {
  const wordsByOccurrence = new Map(
    words.map((word) => [occurrenceKey(word), word]),
  )
  const occurrences = new Set([
    ...wordsByOccurrence.keys(),
    ...Object.keys(meanings),
  ])

  return Array.from(occurrences, (occurrence) => {
    const word = wordsByOccurrence.get(occurrence)
    const chapter = word && corpus.chapters[word.chapter]
    const analysis = word && chapter && lookupMorphology(chapter, word)
    const segments = analysis ? analysis.segments : []
    const roots = new Set(segments.flatMap(({ root }) => (root ? [root] : [])))

    return {
      occurrence,
      meaning: meanings[occurrence]?.trim() || null,
      annotations_available: Boolean(chapter),
      roots: [...roots],
      grammar: grammarTypes.filter((type) =>
        segments.some(({ partOfSpeech }) =>
          grammarTags[type].test(partOfSpeech),
        ),
      ),
    }
  })
}

function getVerse(occurrence: string) {
  return occurrence.slice(0, occurrence.lastIndexOf(':'))
}

export function buildLibraryCatalogueSql(
  words: readonly WordOccurrence[],
  meanings: Readonly<Record<string, string>>,
  corpus: ReturnType<typeof importCorpus>,
) {
  const occurrences = new Set(words.map(occurrenceKey))
  const presentVerses = new Set([...occurrences].map(getVerse))
  const corpusVerses = new Set(
    Object.values(corpus.chapters).flatMap(({ words }) =>
      Object.keys(words).map(getVerse),
    ),
  )

  if (occurrences.size !== words.length)
    throw new Error('Foundation snapshot contains duplicate occurrences')

  for (const verse of corpusVerses) {
    if (!presentVerses.has(verse))
      throw new Error(`Foundation snapshot is missing aayah ${verse}`)
  }

  for (const { chapter, verse, position } of words) {
    if (
      position > 1 &&
      !occurrences.has(`${chapter}:${verse}:${position - 1}`)
    ) {
      throw new Error(
        `Foundation snapshot has a gap before ${chapter}:${verse}:${position}`,
      )
    }
  }

  const rows = buildLibraryCatalogueRows(words, meanings, corpus).sort(
    (first, second) => first.occurrence.localeCompare(second.occurrence, 'en'),
  )
  const data = JSON.stringify(rows)
  const revision = sha256(data)

  return `begin;
set local standard_conforming_strings = on;
lock table quran_vocabulary_private.library_catalogue in share row exclusive mode;
delete from quran_vocabulary_private.library_occurrences;
insert into quran_vocabulary_private.library_occurrences (occurrence, meaning, annotations_available, roots, grammar)
select occurrence, meaning, annotations_available, roots, grammar
from jsonb_to_recordset('${data.replaceAll("'", "''")}'::jsonb)
  as words(occurrence text, meaning text, annotations_available boolean, roots text[], grammar text[]);
insert into quran_vocabulary_private.library_catalogue (revision) values ('${revision}')
on conflict (singleton) do update set revision = excluded.revision;
commit;
`
}

async function writeCatalogue(args: readonly string[]) {
  const [foundationPath, meaningsPath, outputPath] = args

  if (foundationPath === '--fetch-foundation' && meaningsPath) {
    const credentials = resolveQuranCredentials(process.env)
    const source = createQuranFoundation({
      ...credentials,
      timeoutMs: 20_000,
    })
    if (!source.isConfigured)
      throw new Error(
        'Configure credentials for the approved Quran Foundation environment',
      )

    const words = await readFoundationWords(source)
    await writeFile(
      meaningsPath,
      JSON.stringify({
        source: 'Quran Foundation',
        environment: credentials.environment,
        retrievedAt: new Date().toISOString(),
        words,
      }),
      {
        flag: 'wx',
        mode: 0o600,
      },
    )

    return
  }

  if (!foundationPath || !meaningsPath || !outputPath) {
    throw new Error(
      'Use --fetch-foundation <private snapshot JSON> or <snapshot JSON> <private meanings JSON> <private output SQL>',
    )
  }

  const [foundation, meanings, corpus] = await Promise.all([
    readFile(foundationPath, 'utf8').then((input) =>
      z
        .object({
          words: WordOccurrenceSchema.array().nonempty(),
        })
        .parse(JSON.parse(input)),
    ),
    readFile(meaningsPath, 'utf8').then((input) =>
      z.record(VocabularyOccurrenceSchema, z.string()).parse(JSON.parse(input)),
    ),
    readPinnedCorpus().then(({ text }) => importCorpus(text)),
  ])

  await writeFile(
    outputPath,
    buildLibraryCatalogueSql(foundation.words, meanings, corpus),
    { flag: 'wx', mode: 0o600 },
  )
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await writeCatalogue(process.argv.slice(2))
}
