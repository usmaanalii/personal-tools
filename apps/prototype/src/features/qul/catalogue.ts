import resources from './catalogue.json'

export const selectionSources = [
  ['Al-Husary', 'mahmoud-khalil-al-husary-murattal'],
  ['Pickthall', 'english-translation-pickthall'],
  ['Al-Mukhtasar', 'english-al-mukhtasar'],
  ['Word root', 'quran-word-roots'],
  ['Word lemma', 'word-lemma'],
  ['Similar aayahs', 'similar-ayah'],
  ['Topics', 'topics'],
  ['Juz', 'juz'],
  ['English word meanings', 'english-word-by-word-translation'],
  ['QPC Hafs', 'kfgqpc-hafs-script-word-by-word'],
] as const

const readerResources = new Set([
  'kfgqpc-v1-layout-1405h-print',
  'kfgqpc-v2-layout-1421h-print',
  'qpc-v1-font',
  'qpc-v2-font',
  'qpc-v1-glyphs-word-by-word',
  'qpc-v2-glyph-word-by-word',
  'kfgqpc-hafs-script-word-by-word',
  'english-word-by-word-translation',
])

export function getAvailability(resource: QulResource) {
  if (readerResources.has(resource.toParam)) return 'In reader'

  if (
    import.meta.env.DEV &&
    selectionSources.some(([, slug]) => slug === resource.toParam)
  )
    return 'Local export'

  return 'On QUL'
}

export const catalogueApi = 'https://qul.tarteel.ai/api/catalog'

export const groups = [
  ['Words & morphology', 'morphology', 'transliteration'],
  ['Translations', 'translation'],
  ['Tafsir', 'tafsir'],
  ['Recitation', 'recitation'],
  [
    'Themes & related aayahs',
    'similar-ayah',
    'mutashabihat',
    'ayah-theme',
    'ayah-topics',
  ],
  ['Mushaf layouts', 'mushaf-layout'],
  ['Script & fonts', 'quran-script', 'font'],
  ['Surah & page data', 'surah-info', 'quran-metadata'],
] as const

export type QulResource = Readonly<(typeof resources)[number]>

export function getSource(slug: string) {
  const resource = resources.find((entry) => entry.toParam === slug)

  if (!resource) throw new Error(`Unknown QUL resource: ${slug}`)

  return resource
}

export function getResourceUrl(resource: QulResource) {
  return `https://qul.tarteel.ai/resources/${resource.type}/${resource.toParam}`
}

export function getSources(query: string, language: string) {
  const words = query.trim().toLowerCase().split(/\s+/)

  return groups
    .map(([label, ...types]) => {
      const matches = resources.filter((resource) => {
        if (!types.some((type) => type === resource.type)) return false

        if (language && resource.language !== language) return false

        const terms = [
          label,
          resource.name,
          resource.language,
          resource.granularity,
          resource.type,
          ...resource.formats,
        ]
          .join(' ')
          .toLowerCase()

        return words.every((word) => terms.includes(word))
      })

      return { label, matches }
    })
    .filter((group) => group.matches.length > 0)
}
