export const laneCollectionPath = 'v3/dictionaries/lane/entries'

export const mufradatCollectionPath = 'v3/dictionaries/mufradat/entries'

const lookupKeys = ['root', 'lemma'] as const

export const dictionaryRoutes = [
  { path: mufradatCollectionPath, queryKeys: [...lookupKeys, 'cursor'] },
  { path: laneCollectionPath, queryKeys: [...lookupKeys, 'cursor'] },
  { path: 'v2/dictionary', queryKeys: lookupKeys },
  { path: 'v2/dictionary/entries', queryKeys: [...lookupKeys, 'cursor'] },
  { path: 'v2/mufradat', queryKeys: lookupKeys },
  { path: 'v2/mufradat/entries', queryKeys: lookupKeys },
] as const

export const readerReadMethod = 'GET'
export const chapterCataloguePath = 'v3/chapters'
export const versePagePath = 'v3/chapters/{chapter}/verses'
export const versePageRoute = /^v3\/chapters\/([^/]+)\/verses$/

export const wordOccurrencePath =
  'v3/chapters/{chapter}/verses/{verse}/words/{position}'
export const wordOccurrenceRoute =
  /^v3\/chapters\/([^/]+)\/verses\/([^/]+)\/words\/([^/]+)$/
export const searchPagePath = 'v3/search'
export const coveragePath = 'v3/coverage'
export const readerV3Paths: readonly string[] = [
  chapterCataloguePath,
  versePagePath,
  coveragePath,
  searchPagePath,
  wordOccurrencePath,
  laneCollectionPath,
  mufradatCollectionPath,
]

export const readerReadPaths: readonly string[] = [
  'chapters',
  'verses',
  'v2/chapters',
  'v2/verses',
  'v2/search',
  'v2/word-details',
  'v2/coverage/lookup',
  ...dictionaryRoutes
    .map(({ path }) => path)
    .filter((path) => path.startsWith('v2/')),
]
