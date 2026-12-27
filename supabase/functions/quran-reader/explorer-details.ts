import { readTranslationText } from './translation-text.ts'
import * as z from 'zod'
import {
  introductionIds,
  IntroductionSchema,
  DetailSchema,
  ExplorerVerseSchema,
  ExplorerWordSchema,
  type DetailQuery,
} from '../../../packages/api-contracts/src/quran-explorer.ts'

const providerVerse = z.object({
  verse: ExplorerVerseSchema.extend({
    words: z.array(z.unknown()),
  }),
})

export async function readExplorerDetails(
  { ayah, view }: DetailQuery,
  environment: string,
  read: (path: string) => Promise<unknown>,
) {
  if (view === 'intro-en' || view === 'intro-ar') {
    const chapter = Number(ayah.split(':')[0])
    const language = view === 'intro-en' ? 'en' : 'ar'
    const path = `chapters/${chapter}/info?language=${language}`
    const { chapter_info: info } = z
      .object({ chapter_info: IntroductionSchema })
      .parse(await read(path))
    const id = introductionIds[view]

    if (info.chapter_id !== chapter || info.resource_id !== id)
      throw new Error('Unexpected introduction')

    const text = readTranslationText(
      info.text.replace(/<\/(p|h[1-6]|li)>/gi, '$&\n\n'),
    )

    return DetailSchema.parse({
      environment,
      ayah,
      path,
      data: { chapter_info: { ...info, text } },
    })
  }

  if (view === 'layouts') {
    const path = 'mushafs'

    return DetailSchema.parse({
      environment,
      ayah,
      path,
      data: await read(path),
    })
  }

  const path = `verses/by_key/${ayah}?language=en&words=true&fields=text_uthmani,text_imlaei,text_indopak,text_uthmani_simple,text_imlaei_simple&word_fields=text_uthmani,text_qpc_hafs`
  const { verse } = providerVerse.parse(await read(path))

  if (verse.verse_key !== ayah) throw new Error('Unexpected verse')

  const words = verse.words.flatMap((value) => {
    const result = ExplorerWordSchema.safeParse(value)

    return result.success ? [result.data] : []
  })

  return DetailSchema.parse({
    environment,
    ayah,
    path,
    data: { verse: { ...verse, words } },
  })
}
