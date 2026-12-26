import type {
  Chapter,
  VersesRequest,
  VersesResponse,
} from '@scratch-pages/api-contracts/quran-reading'
import type { VerseWordField } from '@scratch-pages/api-contracts/quran-word-details'
import { getSupabaseConfig } from '../../app/supabase-config'
import { bindReader } from './reader-client'

export { InvalidQuranCursor } from './reader-client'
export type { Chapter }
export type Ayah = Pick<
  VersesResponse['verses'][number],
  'number' | 'arabic' | 'words'
> & {
  translation: string
}
export type VersePage = Omit<VersesResponse, 'verses'> & { verses: Ayah[] }

export const {
  getChapters,
  getWordOccurrence,
  getWordGrammar,
  getSearchResults,
  lookupCoverage,
  getLaneEntries,
  getMufradatEntries,
  verses,
} = bindReader(getSupabaseConfig)

export function getVersePage(
  {
    chapter,
    page,
    ...options
  }: VersesRequest & { readonly include?: readonly VerseWordField[] },
  signal: AbortSignal,
) {
  return verses(chapter, page, { ...options, signal })
}

export async function getVerses(
  chapter: number,
  page: number,
  signal: AbortSignal,
): Promise<VersePage> {
  const { nextPage, translationName, items } = await getVersePage(
    { chapter, page, include: ['words', 'grammar', 'lane', 'mufradat'] },
    signal,
  )

  const verses = items.map(
    ({ number, arabic, translation, words }): Ayah => ({
      number,
      arabic,
      translation,
      ...(words && {
        words: words.map((word) => ({ ...word, chapter, verse: number })),
      }),
    }),
  )

  return { verses, nextPage, translationName }
}
