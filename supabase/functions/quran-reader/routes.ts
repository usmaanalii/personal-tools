export const laneCollectionPath = 'v3/dictionaries/lane/entries'

export const mufradatCollectionPath = 'v3/dictionaries/mufradat/entries'

const lookupKeys = ['root', 'lemma'] as const

export const dictionaryRoutes = [
  { path: mufradatCollectionPath, queryKeys: [...lookupKeys, 'cursor'] },
  { path: laneCollectionPath, queryKeys: [...lookupKeys, 'cursor'] },
] as const

export const readerReadMethod = 'GET'
export const chapterCataloguePath = 'v3/chapters'

export function acceptsRequestWithoutOrigin(method: string, path: string) {
  return method === readerReadMethod && path === chapterCataloguePath
}

export const versePagePath = 'v3/chapters/{chapter}/verses'
export const versePageRoute = /^v3\/chapters\/([^/]+)\/verses$/

export const wordOccurrencePath =
  'v3/chapters/{chapter}/verses/{verse}/words/{position}'
export const wordOccurrenceRoute =
  /^v3\/chapters\/([^/]+)\/verses\/([^/]+)\/words\/([^/]+)$/
export const searchPagePath = 'v3/search'
export const coveragePath = 'v3/word-root-coverage'
export const audioPath = 'v3/quran-com-content-explorer/audio'
export const studyPath = 'v3/quran-com-content-explorer/study'
export const detailsPath = 'v3/quran-com-content-explorer/details'
export const sourcesPath = 'v3/quran-com-content-explorer/sources'
export const translationPath = 'v3/quran-com-content-explorer/translation'
export const readerV3Paths: readonly string[] = [
  audioPath,
  studyPath,
  detailsPath,
  sourcesPath,
  translationPath,
  chapterCataloguePath,
  versePagePath,
  coveragePath,
  searchPagePath,
  wordOccurrencePath,
  laneCollectionPath,
  mufradatCollectionPath,
]
