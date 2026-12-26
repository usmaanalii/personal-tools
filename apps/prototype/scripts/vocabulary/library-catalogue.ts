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
  type MorphologySegment,
  WordOccurrenceSchema,
  type WordOccurrence,
} from 'edge-functions/quran-reader/morphology-data'
import { z } from 'zod'
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import {
  readPinnedCorpus,
  sha256,
} from 'edge-functions/quran-reader/assets/source'
import { alignMushafToCorpus, readMushaf } from './mushaf-alignment.ts'

const grammarTags = {
  noun: /(?:noun|adjective|adverb)$/i,
  verb: /^Verb$/,
  particle: /(?:particle|preposition|conjunction|determiner| lam)$/i,
}

type Grammar = NonNullable<VocabularyLibraryQuery['grammar']>
const grammarTypes: readonly Grammar[] = ['noun', 'verb', 'particle']

function getGrammarAndRoots(segments: readonly MorphologySegment[]) {
  const roots = new Set(segments.flatMap(({ root }) => (root ? [root] : [])))

  return {
    roots: [...roots],
    grammar: grammarTypes.filter((type) =>
      segments.some(
        ({ kind, partOfSpeech }) =>
          (type !== 'particle' || kind === 'stem') &&
          grammarTags[type].test(partOfSpeech),
      ),
    ),
  }
}

export async function buildQulLibraryAnnotations() {
  const [source, mushaf] = await Promise.all([readPinnedCorpus(), readMushaf()])

  return alignMushafToCorpus(mushaf, importCorpus(source.text)).map(
    ({ occurrence, alignment, morphology }) => ({
      occurrence,
      ...getGrammarAndRoots(
        alignment === 'verified' ? (morphology?.segments ?? []) : [],
      ),
    }),
  )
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
    return {
      occurrence,
      meaning: meanings[occurrence]?.trim() || null,
      annotations_available: Boolean(chapter),
      ...getGrammarAndRoots(analysis ? analysis.segments : []),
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

async function writeQulCatalogue(outputPath: string) {
  const rows = await buildQulLibraryAnnotations()
  const data = JSON.stringify(rows)
  const revision = sha256(data)
  const sql = `begin;
set local standard_conforming_strings = on;
lock table quran_vocabulary_private.library_catalogue in share row exclusive mode;
do $publication$
begin
  if not exists (select 1 from quran_vocabulary_private.library_catalogue) then
    raise exception 'Publish the Foundation library catalogue before QUL annotations';
  end if;
end;
$publication$;
delete from quran_vocabulary_private.library_qul_annotations;
insert into quran_vocabulary_private.library_qul_annotations (occurrence, roots, grammar)
select occurrence, roots, grammar
from jsonb_to_recordset('${data.replaceAll("'", "''")}'::jsonb)
  as words(occurrence text, roots text[], grammar text[]);
update quran_vocabulary_private.library_catalogue set qul_revision = '${revision}';
commit;
`

  await writeFile(outputPath, sql, { flag: 'wx', mode: 0o600 })
}

async function writeCatalogue(args: readonly string[]) {
  const [foundationPath, meaningsPath, outputPath] = args

  if (foundationPath === '--qul' && (!meaningsPath || outputPath))
    throw new Error('Supply a QUL output SQL path')

  if (foundationPath === '--qul' && meaningsPath)
    return writeQulCatalogue(meaningsPath)

  if (!foundationPath || !meaningsPath || !outputPath) {
    throw new Error(
      'Supply an approved word snapshot JSON, private meanings JSON, and an output SQL path',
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
