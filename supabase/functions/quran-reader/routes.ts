const lookupKeys = ['root', 'lemma'] as const

export const dictionaryRoutes = [
  { path: 'v2/dictionary', queryKeys: lookupKeys },
  { path: 'v2/dictionary/entries', queryKeys: [...lookupKeys, 'cursor'] },
  { path: 'v2/mufradat', queryKeys: lookupKeys },
  { path: 'v2/mufradat/entries', queryKeys: lookupKeys },
] as const

export const readerReadMethod = 'GET'
export const chapterCataloguePath = 'v3/chapters'

export const readerReadPaths: readonly string[] = [
  'chapters',
  'verses',
  'v2/chapters',
  chapterCataloguePath,
  'v2/verses',
  'v2/search',
  'v2/word-details',
  'v2/coverage/lookup',
  ...dictionaryRoutes.map(({ path }) => path),
]
