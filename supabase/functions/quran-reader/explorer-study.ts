import { ReaderRateLimited } from './reader-content.ts'
import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5'
import * as z from 'zod'
import {
  englishWorks,
  StudySchema,
  tafsirs,
  type StudyQuery,
} from '../../../packages/api-contracts/src/quran-explorer.ts'
import { readTranslationText } from './translation-text.ts'

const fields = '?fields=verse_key,resource_id,resource_name,language_id'
const work = z.object({
  resource_id: z.number(),
  resource_name: z.string(),
  language_id: z.number(),
  verse_key: z.string(),
  text: z.string(),
})
const commentary = z.object({
  tafsir: work.extend({ verses: z.record(z.string(), z.unknown()) }),
})

function plain(markup: string) {
  return readTranslationText(markup.replace(/<\/(p|h[1-6]|li)>/gi, '$&\n\n'))
}

function getNotes(node: DefaultTreeAdapterTypes.ChildNode): number[] {
  if (
    !('tagName' in node) ||
    ['script', 'style', 'template'].includes(node.tagName)
  )
    return []
  if (node.tagName !== 'sup') return node.childNodes.flatMap(getNotes)

  const id = node.attrs.find((attr) => attr.name === 'foot_note')?.value

  return id && /^[1-9]\d{0,8}$/.test(id) ? [Number(id)] : []
}

const footnote = z.object({
  foot_note: z.object({
    id: z.number(),
    language_name: z.literal('english'),
    text: z.string(),
  }),
})

export async function readExplorerStudy(
  query: StudyQuery,
  environment: string,
  read: (path: string) => Promise<unknown>,
) {
  const { ayah, view } = query
  const language = view.endsWith('-ar') ? 'ar' : 'en'

  if (view.startsWith('hadith-')) {
    const path = `hadith_references/by_ayah/${ayah}/hadiths?language=${language}&limit=10`
    const { hadiths } = z
      .object({
        language: z.literal(language),
        hadiths: z.array(
          z.object({
            name: z.string(),
            hadithNumber: z.string(),
            hadith: z.array(
              z.object({
                lang: z.string(),
                urn: z.number(),
                body: z.string(),
              }),
            ),
          }),
        ),
      })
      .parse(await read(path))
    const items = hadiths.flatMap((row) =>
      row.hadith
        .filter((h) => h.lang === language)
        .map((h) => ({
          id: String(h.urn),
          lang: language,
          title: `${row.name} · ${row.hadithNumber}`,
          text: plain(h.body),
        })),
    )

    return StudySchema.parse({ ...query, environment, path, items })
  }

  if (view.startsWith('answers-')) {
    const path = `answers/by_ayah/${ayah}?language=${language}&pageSize=10`
    const entry = z.object({
      language: z.string(),
      status: z.string(),
      body: z.string(),
    })
    const { questions } = z
      .object({
        questions: z.array(
          entry.extend({
            ranges: z.array(z.string()).nullish(),
            answers: z.array(entry.extend({ id: z.string() })),
          }),
        ),
      })
      .parse(await read(path))
    const published = (row: z.infer<typeof entry>) =>
      row.status === 'Published' && row.language === language
    const items = questions.filter(published).flatMap((question) => {
      const range = question.ranges
        ?.map((value) => value.split('-'))
        .find(
          ([start, end]) =>
            start &&
            end &&
            start.localeCompare(ayah, 'en', { numeric: true }) <= 0 &&
            end.localeCompare(ayah, 'en', { numeric: true }) >= 0,
        )

      if (!range) return []

      return question.answers.filter(published).map((answer) => ({
        id: answer.id,
        title: plain(question.body),
        lang: language,
        text: plain(answer.body),
        from: range[0],
        to: range[1],
      }))
    })

    return StudySchema.parse({ ...query, environment, path, items })
  }

  if (view === 'media') {
    const path = 'resources/verse_media'
    const { verse_media } = z
      .object({
        verse_media: z.array(
          z.object({
            id: z.number(),
            name: z.string(),
            author_name: z.string(),
            language_name: z.string(),
          }),
        ),
      })
      .parse(await read(path))
    const items = verse_media
      .filter((row) => row.language_name === 'english')
      .map((row) => ({
        id: String(row.id),
        title: plain(row.name),
        text: plain(row.author_name),
        lang: 'en',
      }))

    return StudySchema.parse({ ...query, environment, path, items })
  }

  if (view === 'related') {
    const path = `related_verses/by_key/${ayah}?language=en&per_page=50`
    const { related_verses } = z
      .object({
        related_verses: z.array(
          z.object({
            id: z.number(),
            verse_key_from: z.string(),
            verse_key_to: z.string(),
            relation: z.string(),
          }),
        ),
      })
      .parse(await read(path))

    return StudySchema.parse({
      ...query,
      environment,
      path,
      items: related_verses.map((row) => ({
        id: String(row.id),
        from: row.verse_key_from,
        to: row.verse_key_to,
        lang: 'en',
        title: 'Related passage',
        text: plain(row.relation),
      })),
    })
  }

  const translation = Object.entries(englishWorks).find(([id]) => id === view)

  if (translation) {
    const path = `translations/${view}/by_ayah/${ayah}${fields}`
    const { translations } = z
      .object({ translations: z.array(work).length(1) })
      .parse(await read(path))
    const row = translations[0]

    if (
      !row ||
      row.verse_key !== ayah ||
      row.language_id !== 38 ||
      row.resource_id !== Number(view) ||
      row.resource_name !== translation[1]
    )
      throw new Error('Unexpected translation')

    const ids = Array.from(
      new Set(parseFragment(row.text).childNodes.flatMap(getNotes)),
    )
    const notes = await Promise.all(
      ids.slice(0, 10).map(async (id) => {
        try {
          const { foot_note: note } = footnote.parse(
            await read(`foot_notes/${id}`),
          )

          return { id, text: note.id === id ? plain(note.text) || null : null }
        } catch (error) {
          if (error instanceof ReaderRateLimited) throw error

          return { id, text: null }
        }
      }),
    )

    return StudySchema.parse({
      ...query,
      environment,
      path,
      items: [
        {
          id: view,
          title: row.resource_name,
          lang: 'en',
          text: plain(row.text),
          notes,
        },
      ],
    })
  }

  const path = `tafsirs/${view}/by_ayah/${ayah}${fields}`
  const { tafsir } = commentary.parse(await read(path))
  const keys = Object.keys(tafsir.verses).sort((a, b) =>
    a.localeCompare(b, 'en', { numeric: true }),
  )
  const lang = ['168', '169', '817'].includes(view) ? 'en' : 'ar'
  const title = Object.entries(tafsirs).find(([id]) => id === view)?.[1]

  if (
    tafsir.resource_id !== Number(view) ||
    tafsir.resource_name !== title ||
    tafsir.language_id !== (lang === 'en' ? 38 : 9) ||
    !keys.includes(ayah) ||
    !keys.includes(tafsir.verse_key)
  )
    throw new Error('Unexpected commentary')

  return StudySchema.parse({
    ...query,
    environment,
    path,
    items: [
      {
        id: view,
        title,
        lang,
        text: plain(tafsir.text),
        from: keys[0],
        to: keys.at(-1),
      },
    ],
  })
}
