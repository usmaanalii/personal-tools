import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { verificationPlan } from './verification-inputs.mjs'

const root = 'apps/prototype/'
const browserRoot = `${root}tests/prototypes/`
const routes = [
  'mushaf',
  'quran',
  'quran-data-coverage',
  'quran-hifz',
  'quran-vocabulary',
  'study-library',
]
const studyConsumers = ['quran', 'quran-vocabulary', 'study-library']
const mushafConsumers = routes.filter(
  (route) => route !== 'quran-data-coverage',
)
const journeys = new Map([
  ['quran/reader-auth.e2e.ts', routes],
  ['quran/vocabulary-layout.e2e.ts', ['quran-vocabulary', 'mushaf']],
  ['quran/study-mistakes.e2e.ts', ['study-library']],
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
  ['quran/surahs.e2e.ts', ['quran-vocabulary']],
  ['quran/vocabulary-library.e2e.ts', ['quran-vocabulary']],
  ['quran/vocabulary-search.e2e.ts', ['quran-vocabulary']],
  ['quran/vocabulary-touch.e2e.ts', ['quran-vocabulary']],
  ['quran/recitation-calendar.e2e.ts', ['quran-hifz', 'mushaf']],
  ['quran/vocabulary.e2e.ts', ['quran-vocabulary']],
])

const shellInputs = new Set(
  [
    'quran-vocabulary/paths.ts',
    'quran-vocabulary/vocabulary-sign-in.tsx',
    'quran-vocabulary/vocabulary-sign-in-context.tsx',
    'quran/reader-loading.tsx',
    'src/features/mushaf/mushaf-pages.ts',
    'src/features/mushaf/mushaf-source.ts',
  ].map((path) => root + path),
)

function getOwners(path) {
  if (shellInputs.has(path) || path.includes('/test-utils/')) return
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

function getFallback(paths, files, tests) {
  if (tests.some((path) => !isSharedTest(path) && !getOwners(path)))
    return 'Unassigned test file.'
  if (!paths?.length) return 'No comparable changes.'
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

export function getPrototypeTests(paths, files = getTrackedFiles()) {
  const vitest = files.filter(
    (path) => path.startsWith(root) && /\.test\.tsx?$/.test(path),
  )
  const browser = files.filter(
    (path) =>
      path.startsWith(browserRoot) &&
      path.endsWith('.e2e.ts') &&
      !path.endsWith('-deployment.e2e.ts'),
  )
  const inputs = paths?.filter(
    (path) => verificationPlan([path]).tasks.size > 0,
  )
  const reason = getFallback(inputs, files, [...vitest, ...browser])
  const collections = reason
    ? routes
    : [...new Set(inputs.flatMap(getOwners))].sort()
  const selected = (path) =>
    isSharedTest(path) ||
    (getOwners(path)?.some((name) => collections.includes(name)) ?? true)

  return {
    reason,
    collections,
    vitest: vitest.filter(selected),
    browser: browser.filter(selected),
    skippedVitest: vitest.filter((path) => !selected(path)),
    skippedBrowser: browser.filter((path) => !selected(path)),
  }
}

export function reportPrototypeTests(paths, summary) {
  if (!summary) return

  const {
    collections,
    reason,
    vitest,
    browser,
    skippedVitest,
    skippedBrowser,
  } = getPrototypeTests(paths)
  const scope = reason ? `Full suites. ${reason}` : collections.join(', ')
  const skipped = [...skippedVitest, ...skippedBrowser]
  const lines = [
    '',
    '### Prototype test collections',
    '',
    `Preview only. CI still runs the full selected suites. Proposed scope: ${scope}`,
    '',
    `- Vitest: ${vitest.length} of ${vitest.length + skippedVitest.length} files`,
    `- Playwright: ${browser.length} of ${browser.length + skippedBrowser.length} files across desktop and mobile`,
    '',
    `Would skip ${skipped.length} files`,
    '',
    ...skipped.map((path) => `    ${JSON.stringify(path.slice(root.length))}`),
    '',
  ]

  appendFileSync(summary, lines.join('\n'))
}
