import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { verificationPlan } from './verification-inputs.mjs'

const root = 'apps/prototype/'
const browserRoot = `${root}tests/prototypes/`
const routes = [
  'recitation-library',
  'recitation-trial',
  'digitalkhatt',
  'hifz-revision-planner',
  'mushaf-reader',
  'quran-com-content-explorer',
  'qul-resource-browser',
  'tilawa-lab',
  'hifdh-companion',
  'quran',
  'quran-word-root-coverage',
  'quran-vocabulary-tracker',
  'quran-questions-recall',
]
const studyConsumers = [
  'hifz-revision-planner',
  'quran',
  'quran-com-content-explorer',
  'quran-vocabulary-tracker',
  'quran-questions-recall',
  'recitation-library',
]
const mushafConsumers = routes.filter(
  (route) =>
    route !== 'quran-word-root-coverage' &&
    route !== 'recitation-library' &&
    route !== 'recitation-trial',
)
const journeys = new Map([
  ['tilawa-lab.e2e.ts', ['tilawa-lab']],
  ['hifdh-companion.e2e.ts', ['hifdh-companion', 'tilawa-lab']],
  ['quran/recitation-library.e2e.ts', ['recitation-library']],
  ['quran/recitation-trial.e2e.ts', ['recitation-trial']],
  ['qul-resource-browser.e2e.ts', ['qul-resource-browser']],
  ['quran/reader-auth.e2e.ts', routes],
  [
    'quran/vocabulary-layout.e2e.ts',
    ['quran-vocabulary-tracker', 'mushaf-reader'],
  ],
  ['quran/study-mistakes.e2e.ts', ['quran-questions-recall']],
  ['quran/study-reading.e2e.ts', ['quran-questions-recall']],
  ['quran/dictionary-browser.e2e.ts', ['quran']],
  ['quran/expanded-dictionaries.e2e.ts', ['quran']],
  ['quran/loading-layout.e2e.ts', ['quran']],
  ['quran/mobile-reading-space.e2e.ts', ['quran']],
  ['quran/mufradat-browser.e2e.ts', ['quran']],
  ['quran/reader-presentation.e2e.ts', ['quran']],
  ['quran/reader.e2e.ts', ['quran']],
  ['quran/search.e2e.ts', ['quran']],
  ['quran/word-availability-browser.e2e.ts', ['quran']],
  ['quran/word-dialog-browser.e2e.ts', ['quran']],
  ['quran/surahs.e2e.ts', ['quran-vocabulary-tracker']],
  ['quran/vocabulary-library.e2e.ts', ['quran-vocabulary-tracker']],
  ['quran/vocabulary-search.e2e.ts', ['quran-vocabulary-tracker']],
  ['quran/vocabulary-touch.e2e.ts', ['quran-vocabulary-tracker']],
  [
    'quran/recitation-calendar.e2e.ts',
    ['hifz-revision-planner', 'mushaf-reader'],
  ],
  ['quran/recitation-disclosures.e2e.ts', ['hifz-revision-planner']],
  ['quran/vocabulary.e2e.ts', ['quran-vocabulary-tracker']],
])

const globalInputs = new Set(
  [
    'quran-vocabulary-tracker/paths.ts',
    'quran-vocabulary-tracker/vocabulary-sign-in.tsx',
    'quran-vocabulary-tracker/vocabulary-sign-in-context.tsx',
    'quran/reader-loading.tsx',
    'src/features/mushaf/mushaf-pages.ts',
    'src/features/mushaf/mushaf-source.ts',
    'src/features/mushaf/reading-layout.ts',
    'src/features/study/study-search-text.ts',
  ].map((path) => root + path),
)

function getOwners(path) {
  if (globalInputs.has(path) || path.includes('/test-utils/')) return
  if (path.startsWith(`${root}src/features/study/`)) return studyConsumers
  if (path.startsWith(`${root}src/features/mushaf/`)) return mushafConsumers
  if (path.startsWith(browserRoot))
    return journeys.get(path.slice(browserRoot.length))

  const route = routes.find((name) => path.startsWith(`${root}${name}/`))

  if (route) return [route]
}

function isSharedTest(path) {
  return (
    path.startsWith(`${root}src/`) ||
    path.startsWith(`${root}tests/infrastructure/`)
  )
}

export function isPrototypeTestSpec(path) {
  if (path.startsWith(`${root}tests/`)) return /\.(?:e2e|test)\.ts$/.test(path)

  return (
    /\.test\.tsx?$/.test(path) &&
    (isSharedTest(path) ||
      routes.some((route) => path.startsWith(`${root}${route}/`)))
  )
}

function getFallback(paths, files, tests, routesOnly) {
  if (tests.some((path) => !isSharedTest(path) && !getOwners(path)))
    return 'Unassigned test file.'

  if (!paths?.length) return 'No comparable changes.'

  if (
    routesOnly &&
    paths.some(
      (path) => path.startsWith(`${root}src/`) || path.endsWith('.css'),
    )
  ) {
    return 'Shared source or styles changed.'
  }

  if (paths.some((path) => !getOwners(path))) return 'Global or unmapped input.'

  if (paths.some((path) => !files.includes(path)))
    return 'Removed or unavailable input.'
}

function getTrackedFiles() {
  return execFileSync('git', ['ls-files', '-z', '--', root], {
    encoding: 'utf8',
  })
    .split('\0')
    .filter(Boolean)
}

function getInventory(files) {
  const vitest = files.filter(
    (path) => path.startsWith(root) && /\.test\.tsx?$/.test(path),
  )
  const browser = files.filter(
    (path) =>
      path.startsWith(browserRoot) &&
      path.endsWith('.e2e.ts') &&
      !path.endsWith('-deployment.e2e.ts'),
  )

  return { vitest, browser }
}

export function getPrototypeTests(
  paths,
  files = getTrackedFiles(),
  { routesOnly = false } = {},
) {
  const inventory = getInventory(files)
  const inputs = paths?.filter(
    (path) => verificationPlan([path]).tasks.size > 0,
  )
  const reason = getFallback(
    inputs,
    files,
    [...inventory.vitest, ...inventory.browser],
    routesOnly,
  )
  const collections = reason
    ? routes
    : [...new Set(inputs.flatMap(getOwners))].sort()

  return { reason, collections, ...getCollectionTests(collections, inventory) }
}

export function getSelectedTests(scope) {
  const collections = scope?.split(',')

  if (!collections?.every((name) => routes.includes(name))) return null

  return getCollectionTests(collections, getInventory(getTrackedFiles()))
}

function getCollectionTests(collections, { vitest, browser }) {
  const selected = (path) =>
    isSharedTest(path) ||
    (getOwners(path)?.some((name) => collections.includes(name)) ?? true)

  return {
    vitest: vitest.filter(selected),
    browser: browser.filter(selected),
    skippedVitest: vitest.filter((path) => !selected(path)),
    skippedBrowser: browser.filter((path) => !selected(path)),
  }
}

export function reportPrototypeTests(paths, summary, output) {
  const {
    collections,
    reason,
    vitest,
    browser,
    skippedVitest,
    skippedBrowser,
  } = getPrototypeTests(paths, getTrackedFiles(), { routesOnly: true })

  if (!reason) {
    appendFileSync(output, `test_collections=${collections.join(',')}\n`)
  }

  if (!summary) return

  const scope = reason ? `Full suites. ${reason}` : collections.join(', ')
  const skipped = [...skippedVitest, ...skippedBrowser]
  const lines = [
    '',
    '### Prototype test collections',
    '',
    `Selected collections: ${scope}`,
    '',
    `- Vitest: ${vitest.length} of ${vitest.length + skippedVitest.length} files`,
    `- Playwright: ${browser.length} of ${browser.length + skippedBrowser.length} files across desktop and mobile`,
    '',
    `Excluded ${skipped.length} files`,
    '',
    ...skipped.map((path) => `    ${JSON.stringify(path.slice(root.length))}`),
    '',
  ]

  appendFileSync(summary, lines.join('\n'))
}
