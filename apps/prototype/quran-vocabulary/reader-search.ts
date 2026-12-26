import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { validPage } from '../src/features/mushaf/mushaf-page'
import { getReadingPreferences } from './use-reading-preferences'

export function parseReaderSearch(search: Record<string, unknown>) {
  const value =
    search['page'] === undefined
      ? getReadingPreferences()?.page
      : search['page']

  const word = wordReferenceSchema.safeParse(search['word'])
  const start = wordReferenceSchema.safeParse(search['start'])
  const ayah =
    typeof search['ayah'] === 'string' &&
    /^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(search['ayah'])
      ? search['ayah']
      : undefined

  return {
    find: search['find'] === 1 ? 1 : undefined,
    layout:
      search['layout'] === 'aayah' || search['layout'] === 'mushaf'
        ? search['layout']
        : undefined,
    origin: search['origin'] === 1 ? 1 : undefined,
    ayah,
    page: typeof value === 'number' && validPage(value) ? value : 1,
    start: start.success ? start.data : undefined,
    view: search['view'] === 'word' && word.success ? 'word' : 'read',
    word: word.success && search['view'] === 'word' ? word.data : undefined,
  }
}
export type ReaderSearch = ReturnType<typeof parseReaderSearch>
