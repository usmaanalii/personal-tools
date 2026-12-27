import * as z from 'zod'
import { ExplorerSourcesSchema } from '../../../packages/api-contracts/src/quran-explorer.ts'

const work = z.object({
  id: z.number(),
  name: z.string(),
  language_name: z.string(),
  translated_name: z.object({ name: z.string().nullish() }).optional(),
})
const groups = {
  translations: 'Translations and transliteration',
  tafsirs: 'Tafsir',
  word_by_word_translations: 'Word meanings',
  chapter_infos: 'Chapter introductions',
  verse_media: 'Verse media',
}
const named = work.pick({ id: true, name: true })
const layouts = z.object({
  mushafs: z.array(named.extend({ font: z.string() })),
})
const recitations = z.object({
  recitations: z.array(
    z.object({
      id: z.number(),
      reciter_name: z.string(),
      style: z.string().nullish(),
    }),
  ),
})
const chapters = z.object({
  reciters: z.array(
    named.extend({ style: z.object({ name: z.string().nullish() }).nullish() }),
  ),
})
const qaris = z.array(
  named.extend({
    section_id: z.number().nullish(),
    arabic_name: z.string().nullish(),
  }),
)

export async function readExplorerSources(
  read: (path: string) => Promise<unknown>,
) {
  const works = Object.entries(groups).map(async ([key, group]) => {
    const data = await read(`resources/${key}?language=ar`)
    const rows = z.object({ [key]: z.array(work) }).parse(data)[key]

    if (!rows) throw new Error('Missing collection')

    return rows
      .filter((row) => ['arabic', 'english'].includes(row.language_name))
      .map((row) => ({
        group,
        id: row.id,
        language: row.language_name === 'arabic' ? 'Arabic' : 'English',
        name:
          row.language_name === 'arabic'
            ? row.translated_name?.name || row.name
            : row.name,
      }))
  })
  const [titles, books, verses, reciters, audio] = await Promise.all([
    Promise.all(works),
    read('mushafs'),
    read('resources/recitations'),
    read('resources/chapter_reciters'),
    read('audio/qaris'),
  ])

  return ExplorerSourcesSchema.parse([
    ...titles.flat(),
    ...layouts.parse(books).mushafs.map(({ id, name, font }) => ({
      id,
      name,
      language: 'Arabic',
      group: 'Mushafs',
      detail: font,
    })),
    ...recitations
      .parse(verses)
      .recitations.map(({ id, reciter_name, style }) => ({
        id,
        name: reciter_name,
        language: 'Arabic',
        group: 'Aayah recitations',
        detail: style ?? undefined,
      })),
    ...chapters.parse(reciters).reciters.map(({ id, name, style }) => ({
      id,
      name,
      language: 'Arabic',
      group: 'Chapter reciters',
      detail: style?.name ?? undefined,
    })),
    ...qaris
      .parse(audio)
      .filter((row) => [1, 2, 3].includes(row.section_id ?? 0))
      .map(({ id, name, arabic_name }) => ({
        id,
        name,
        language: 'Arabic',
        group: 'Qaris',
        detail: arabic_name ?? undefined,
      })),
  ])
}
