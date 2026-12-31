import assert from 'node:assert/strict'
import test from 'node:test'
import { getPrototypeTests } from '../release-shared/prototype-tests.mjs'
import { getCollectionRun, getProjectFilters } from './run-collection.mjs'

const study =
  'apps/prototype/quran-questions-recall/questions/use-question-draft.ts'
const studyTest = 'apps/prototype/quran-questions-recall/study-related.test.tsx'
const readerTest = 'apps/prototype/quran/linked-questions.test.tsx'
const shared = 'apps/prototype/src/app/app.test.tsx'
const infrastructure =
  'apps/prototype/tests/infrastructure/static-server.test.ts'
const browser = 'apps/prototype/tests/prototypes/quran/'
const mistakes = `${browser}study-mistakes.e2e.ts`
const reading = `${browser}study-reading.e2e.ts`
const dictionary = `${browser}dictionary-browser.e2e.ts`

test('recitation library changes select its browser journey without the dictionary', () => {
  const library = 'apps/prototype/recitation-library/listening.tsx'
  const listening = `${browser}recitation-library.e2e.ts`

  const plan = getPrototypeTests([library], [library, listening, dictionary])

  assert.deepEqual(plan.browser, [listening])
})

test('routine Quran Questions & Recall jobs keep shared UI checks and the same selected journeys on both devices', () => {
  const scope = 'quran-questions-recall'

  const ui = getProjectFilters('ui', scope)
  const desktop = getProjectFilters('desktop', scope)
  const mobile = getProjectFilters('mobile', scope)

  assert.ok(ui.includes('quran-questions-recall/study-related.test.tsx'))
  assert.ok(ui.includes('src/app/app.test.tsx'))
  assert.ok(!ui.includes('quran/linked-questions.test.tsx'))
  assert.deepEqual(mobile, desktop)
  assert.ok(desktop.some((filter) => new RegExp(filter).test(mistakes)))
  assert.ok(!desktop.some((filter) => new RegExp(filter).test(dictionary)))
})

test('the manual check returns app-relative Vitest files and exact Playwright filters for a mixed change', () => {
  const { vitest, playwright } = getCollectionRun(
    [
      'quran-questions-recall/questions/use-question-draft.ts',
      'quran/quran-reader.tsx',
    ],
    'quran,quran-questions-recall',
  )

  assert.ok(vitest.includes('quran-questions-recall/study-related.test.tsx'))
  assert.ok(vitest.includes('quran/linked-questions.test.tsx'))
  assert.ok(!vitest.some((file) => file.startsWith('mushaf-reader/')))
  assert.ok(playwright.some((filter) => new RegExp(filter).test(mistakes)))
  assert.ok(playwright.some((filter) => new RegExp(filter).test(dictionary)))
  assert.ok(
    !playwright.some((filter) => new RegExp(filter).test(`${mistakes}.extra`)),
  )
})

test('a Quran Questions & Recall change includes Profile and shared checks alongside the mistake and reading journeys', () => {
  const profile = 'apps/prototype/profile/profile.test.tsx'
  const files = [
    study,
    studyTest,
    readerTest,
    shared,
    profile,
    infrastructure,
    mistakes,
    reading,
    dictionary,
  ]

  const plan = getPrototypeTests([study], files)

  assert.deepEqual(plan.collections, ['quran-questions-recall'])
  assert.deepEqual(plan.vitest, [studyTest, shared, profile, infrastructure])
  assert.deepEqual(plan.browser, [mistakes, reading])
})

test('shared Study and coverage changes select their combined route tests', () => {
  const feature = 'apps/prototype/src/features/study/study-passages.ts'
  const coverage = 'apps/prototype/quran-word-root-coverage/index.ts'
  const vocabulary = `${browser}vocabulary.e2e.ts`
  const calendar = `${browser}recitation-calendar.e2e.ts`
  const listening = `${browser}recitation-library.e2e.ts`
  const explorer = 'apps/prototype/quran-com-content-explorer/explorer.test.tsx'
  const files = [
    feature,
    study,
    coverage,
    readerTest,
    studyTest,
    explorer,
    mistakes,
    dictionary,
    vocabulary,
    calendar,
    listening,
    `${browser}reader-deployment.e2e.ts`,
    'apps/prototype/tests/pages/catalogue.e2e.ts',
    'apps/prototype/mushaf-reader/search.test.ts',
  ]

  const plan = getPrototypeTests([feature, study, coverage], files)

  assert.deepEqual(plan.collections, [
    'hifz-revision-planner',
    'quran',
    'quran-com-content-explorer',
    'quran-questions-recall',
    'quran-vocabulary-tracker',
    'quran-word-root-coverage',
    'recitation-library',
  ])
  assert.deepEqual(plan.vitest, [readerTest, studyTest, explorer])
  assert.deepEqual(plan.browser, [
    mistakes,
    dictionary,
    vocabulary,
    calendar,
    listening,
  ])
})

test('unavailable comparisons, removed paths, shared helpers and unknown inputs keep both full suites', () => {
  const helper =
    'apps/prototype/quran-questions-recall/test-utils/study-editions.ts'
  const files = [study, helper, studyTest, readerTest, mistakes, dictionary]

  for (const paths of [
    null,
    [],
    [study, 'packages/ui/button.tsx'],
    [study, helper],
    ['apps/prototype/quran/removed.ts'],
  ]) {
    const plan = getPrototypeTests(paths, files)

    assert.ok(plan.reason)
    assert.deepEqual(plan.vitest, [studyTest, readerTest])
    assert.deepEqual(plan.browser, [mistakes, dictionary])
  }
})

test('an unassigned test anywhere in either suite prevents narrowing', () => {
  for (const path of [
    `${browser}new-route.e2e.ts`,
    'apps/prototype/new-route/search.test.tsx',
  ]) {
    const files = [study, readerTest, dictionary, path]

    const plan = getPrototypeTests([study], files)

    assert.equal(plan.reason, 'Unassigned test file.')
    assert.ok(plan.browser.includes(dictionary))
    assert.ok(plan.vitest.includes(readerTest))
    assert.ok([...plan.browser, ...plan.vitest].includes(path))
  }
})

test('a Mushaf change keeps both cross-route journeys and authentication without Reader-only specs', () => {
  const layout = 'apps/prototype/mushaf-reader/mushaf-reader.tsx'
  const auth = `${browser}reader-auth.e2e.ts`
  const calendar = `${browser}recitation-calendar.e2e.ts`
  const vocabulary = `${browser}vocabulary-layout.e2e.ts`
  const files = [layout, auth, calendar, vocabulary, dictionary, mistakes]

  const plan = getPrototypeTests([layout], files)

  assert.deepEqual(plan.browser, [auth, calendar, vocabulary])
})

test('a study change keeps authentication and study journeys and excludes Reader tests', () => {
  const auth = `${browser}reader-auth.e2e.ts`
  const files = [study, studyTest, readerTest, auth, dictionary, mistakes]

  const plan = getPrototypeTests([study], files)

  assert.equal(plan.reason, undefined)
  assert.deepEqual(plan.browser, [auth, mistakes])
  assert.ok(plan.vitest.includes(studyTest))
  assert.ok(!plan.vitest.includes(readerTest))
})

test('shared Mushaf changes select Tilawa and Study journeys and exclude the coverage route', () => {
  const edition = 'apps/prototype/src/features/mushaf/edition-source.ts'
  const tilawa = 'apps/prototype/tests/prototypes/tilawa-lab.e2e.ts'
  const companion = 'apps/prototype/tests/prototypes/hifdh-companion.e2e.ts'
  const files = [edition, readerTest, mistakes, tilawa, companion]

  const plan = getPrototypeTests([edition], files)

  assert.deepEqual(plan.collections, [
    'digitalkhatt',
    'hifdh-companion',
    'hifz-revision-planner',
    'mushaf-reader',
    'qul-resource-browser',
    'quran',
    'quran-com-content-explorer',
    'quran-questions-recall',
    'quran-vocabulary-tracker',
    'tilawa-lab',
  ])
  assert.ok(plan.vitest.includes(readerTest))
  assert.ok(plan.browser.includes(mistakes))
  assert.ok(plan.browser.includes(tilawa))
  assert.ok(plan.browser.includes(companion))
})

test('app shell inputs and search text shared by Study and Mushaf keep the full suite', () => {
  for (const module of [
    'quran-vocabulary-tracker/paths.ts',
    'quran-vocabulary-tracker/vocabulary-sign-in.tsx',
    'quran-vocabulary-tracker/vocabulary-sign-in-context.tsx',
    'quran/word-sources-header.tsx',
    'quran/reader-layout.tsx',
    'src/features/mushaf/mushaf-pages.ts',
    'src/features/mushaf/mushaf-source.ts',
    'src/features/mushaf/reading-layout.ts',
    'src/features/study/study-search-text.ts',
  ]) {
    const path = `apps/prototype/${module}`

    const plan = getPrototypeTests(
      [path],
      [path, mistakes, dictionary, studyTest],
    )

    assert.equal(plan.reason, 'Global or unmapped input.')
    assert.deepEqual(plan.browser, [mistakes, dictionary])
  }
})

test('known documentation leaves the route scope intact but shared package changes select all tests', () => {
  const files = [study, studyTest, readerTest, dictionary, mistakes]

  const docs = getPrototypeTests([study, 'docs/development.md'], files)
  const ui = getPrototypeTests([study, 'packages/ui/src/button.tsx'], files)

  assert.deepEqual(docs.vitest, [studyTest])
  assert.deepEqual(docs.browser, [mistakes])
  assert.equal(ui.reason, 'Global or unmapped input.')
  assert.deepEqual(ui.vitest, [studyTest, readerTest])
})

test('the manual check rejects a wrong collection and a fallback caused by a missing route file', () => {
  assert.throws(
    () => getCollectionRun(['quran/quran-reader.tsx'], 'mushaf-reader'),
    /Expected mushaf-reader, selected quran/,
  )
  assert.throws(
    () => getCollectionRun(['quran/removed.tsx'], 'quran'),
    /Removed or unavailable input/,
  )
})

test('missing or invalid scope runs an unfiltered project and infrastructure always runs in full', () => {
  for (const project of ['ui', 'desktop', 'mobile']) {
    assert.deepEqual(getProjectFilters(project, ''), [])
    assert.deepEqual(getProjectFilters(project, undefined), [])
    assert.deepEqual(
      getProjectFilters(project, 'quran-questions-recall,unknown'),
      [],
    )
  }

  assert.deepEqual(getProjectFilters('infrastructure', 'quran'), [])
})
