import { z } from 'zod'
import {
  englishWorks,
  tafsirs,
} from '@scratch-pages/api-contracts/quran-explorer'

const arabicTafsirs = new Map<string, string>([
  ['14', tafsirs['14']],
  ['15', tafsirs['15']],
  ['16', tafsirs['16']],
  ['90', 'تفسير القرطبي'],
  ['91', 'تفسير السعدي'],
  ['93', 'التفسير الوسيط'],
  ['94', 'تفسير البغوي'],
  ['925', 'تفسير ابن عاشور – التحرير والتنوير'],
  ['926', 'تفسير الجلالين'],
])

export const studyWorks = {
  translation: Object.entries(englishWorks).filter(
    ([, name]) => name !== 'Transliteration',
  ),
  tafsir: Object.entries(tafsirs).map(([id, name]): [string, string] => [
    id,
    arabicTafsirs.get(id) ?? name,
  ]),
}

export const studyDefaultsSchema = z.object({
  translation: z.enum(studyWorks.translation.map(([id]) => id)).optional(),
  tafsir: z.enum(Object.keys(tafsirs)).optional(),
})

export type StudyDefaults = z.infer<typeof studyDefaultsSchema>

export function getArabicTafsir(sources: StudyDefaults | undefined) {
  const id = sources?.tafsir

  return id && arabicTafsirs.has(id) ? id : undefined
}
