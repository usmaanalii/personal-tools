import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockQuranContent } from '../prototypes/quran/content-fixture'

test('opens a shared button through Storybook and refreshes its direct link', async ({
  page,
}) => {
  // Served-app risk: the manager must load its index and iframe assets under the nested prefix.
  await page.goto('./storybook/?path=/story/controls-button--default')
  const preview = page.frameLocator('iframe[title="storybook-preview-iframe"]')
  await expect(
    preview.getByRole('button', { name: 'Check connection', exact: true }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Retry', exact: true }).click()
  await expect(
    preview.getByRole('button', { name: 'Try again', exact: true }),
  ).toBeVisible()
  // Browser risk: Pages has no SPA fallback; query-based deep links must survive a fresh load.
  await page.reload()
  await expect(
    preview.getByRole('button', { name: 'Try again', exact: true }),
  ).toBeVisible()
})

test('lists catalogue entries for the configured prototype routes', async ({
  page,
}) => {
  const destinations = [
    ['Mushaf Reader', 'mushaf', 'prototypes-mushaf-reader'],
    ['Quran reader', 'quran', 'prototypes-quran-reader'],
    [
      'Qur’an data coverage',
      'quran-data-coverage',
      'prototypes-qur-an-data-coverage',
    ],
  ] as const

  await page.goto('./storybook/')
  const sidebar = page.getByRole('navigation', { name: 'Stories' })
  await expect(sidebar.getByText(/^(Prototypes|Themes)$/)).toHaveText([
    'Prototypes',
    'Themes',
  ])
  await expect(
    sidebar.getByRole('button', { name: /^(Foundations|Components)$/ }),
  ).toHaveText(['Foundations', 'Components'])
  const prototypeEntries = sidebar
    .getByRole('link')
    .and(page.locator('[href*="/prototypes-"]'))
  await expect(prototypeEntries).toHaveCount(destinations.length)
  const preview = page.frameLocator('iframe[title="storybook-preview-iframe"]')

  for (const [title, route, entryId] of destinations) {
    await prototypeEntries
      .and(page.locator(`[href$="/docs/${entryId}--docs"]`))
      .click()
    await expect(preview.getByRole('heading', { level: 1 })).toHaveText([title])
    const link = preview.getByRole('link', { name: 'Open prototype (new tab)' })
    await expect(link).toHaveAttribute('href', `../${route}/`)
    const url = await link.evaluate((anchor: HTMLAnchorElement) => anchor.href)
    expect((await page.request.get(url)).ok()).toBe(true)
  }
})

test('opens the generated Mushaf Docs page from its deployed URL', async ({
  page,
}) => {
  // The combined artifact must include the generated entry, prop table and preview assets.
  await page.goto('./storybook/?path=/docs/themes-components-mushafpage--docs')
  const preview = page.frameLocator('iframe[title="storybook-preview-iframe"]')
  await expect(
    preview.getByRole('row', { name: /source.*Defaults to QUL/ }),
  ).toBeVisible()
  await expect(
    preview.getByRole('row', { name: /highlightedWords.*Controlled list/ }),
  ).toBeVisible()
  await expect(
    preview.getByRole('region', { name: 'Mushaf page 3', exact: true }).first(),
  ).toBeVisible()
})

test('finds the original vocabulary audit after refreshing its Pages link', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const recordId = 'design-history-vocabulary-word-targets--docs'
  await page.goto(`./storybook/iframe.html?id=${recordId}&viewMode=docs`)

  const title = page.getByRole('heading', {
    name: 'Word targeting on narrow screens',
  })
  await expect(title).toBeVisible()
  await page.reload()
  await expect(title).toBeVisible()

  const report = page.getByRole('link', { name: 'Original report' })
  await report.focus()
  await expect(report).toBeFocused()
  const reportUrl = await report.evaluate(
    (link: HTMLAnchorElement) => link.href,
  )
  const original = await page.request.get(reportUrl)
  expect(original.ok()).toBe(true)
  expect(await original.text()).toContain('max_score: 20')
  expect(
    (await new AxeBuilder({ page }).include('#storybook-docs').analyze())
      .violations,
  ).toEqual([])
})

test('loads real QUL fonts in embedded Storybook panels and retains the shared font after removal', async ({
  page,
}) => {
  await page.goto(
    './storybook/iframe.html?id=themes-components-mushafpage--embedded-readers',
  )
  const wide = page.getByRole('region', { name: 'Reader', exact: true })
  const duplicate = page.getByRole('region', { name: 'Matching page' })
  const final = page.getByRole('region', { name: 'Final page' })
  const reading = wide.getByRole('region', { name: 'Mushaf page 302' })
  await expect(reading).toBeVisible()
  await expect(
    duplicate.getByRole('region', { name: 'Mushaf page 302' }),
  ).toBeVisible()
  await expect(
    final.getByRole('region', { name: 'Mushaf page 604' }),
  ).toBeVisible()

  const fontIsLoaded = () =>
    reading.evaluate((element) => {
      const family = getComputedStyle(element).fontFamily
      return [...document.fonts].some(
        (font) => font.family === family && font.status === 'loaded',
      )
    })
  expect(await fontIsLoaded()).toBe(true)

  await page.getByRole('button', { name: 'Remove matching page' }).click()
  await expect(duplicate).toHaveCount(0)
  expect(await fontIsLoaded()).toBe(true)
})

test('registers separate native fonts for same-number readers in the Foundation fixture story', async ({
  page,
}) => {
  await page.goto(
    './storybook/iframe.html?id=themes-components-mushafpage--foundation-and-qul',
  )
  const foundation = page.getByRole('region', {
    name: 'Foundation fixture reader',
  })
  const qul = page.getByRole('region', { name: 'QUL reader' })
  const foundationPage = foundation.getByRole('region', {
    name: 'Mushaf page 1',
  })
  const qulPage = qul.getByRole('region', { name: 'Mushaf page 1' })

  await expect(foundationPage).toBeVisible()
  await expect(qulPage).toBeVisible()
  const [foundationFont, qulFont] = await Promise.all(
    [foundationPage, qulPage].map((reader) =>
      reader.evaluate((element) => {
        const family = getComputedStyle(element).fontFamily
        return [...document.fonts].find(
          (font) => font.family === family && font.status === 'loaded',
        )?.family
      }),
    ),
  )
  expect(foundationFont).toBeDefined()
  expect(qulFont).toBeDefined()
  expect(foundationFont).not.toBe(qulFont)
})

test('gives ordinary Mushaf pages the same reading space in both source fixtures', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(
    './storybook/iframe.html?id=themes-components-mushafpage--foundation-and-qul&args=number:3',
  )

  const pages = page.getByRole('region', { name: 'Mushaf page 3', exact: true })
  await expect(pages).toHaveCount(2)
  const [foundation, qul] = await Promise.all([
    pages.nth(0).boundingBox(),
    pages.nth(1).boundingBox(),
  ])
  if (!foundation || !qul) throw new Error('Both readings need visible bounds')

  expect(Math.abs(foundation.width - qul.width)).toBeLessThanOrEqual(1)
  expect(Math.abs(foundation.height - qul.height)).toBeLessThanOrEqual(1)
})

test('preserves Foundation fixture word positions as the viewport changes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(
    './storybook/iframe.html?id=themes-components-mushafpage--foundation-and-qul&args=number:3',
  )
  const reading = page
    .getByRole('region', { name: 'Foundation fixture reader' })
    .getByRole('region', { name: 'Mushaf page 3' })
  await expect(reading.getByRole('button').first()).toBeVisible()
  const getPositions = () =>
    reading.evaluate((element) => {
      const pageBounds = element.getBoundingClientRect()

      return Array.from(element.querySelectorAll('button')).map((word) => {
        const bounds = word.getBoundingClientRect()

        return {
          text: word.textContent,
          x: (bounds.x - pageBounds.x) / pageBounds.width,
          y: (bounds.y - pageBounds.y) / pageBounds.width,
        }
      })
    })
  const portrait = await getPositions()

  await page.setViewportSize({ width: 1280, height: 720 })
  const landscape = await getPositions()

  expect(landscape).toHaveLength(portrait.length)
  for (const [index, word] of portrait.entries()) {
    expect(landscape[index]?.text).toBe(word.text)
    expect(landscape[index]?.x).toBeCloseTo(word.x, 2)
    expect(landscape[index]?.y).toBeCloseTo(word.y, 2)
  }
})

for (const [route, heading] of [
  ['./', 'Prototypes'],
  ['./quran/', 'Al-Fātiḥah'],
] as const) {
  test(`preserves direct loading and refresh of ${route} in the combined artifact`, async ({
    page,
  }) => {
    // Assembly risk: publishing the catalogue must retain each existing static entry and its assets.
    const hostedReader =
      route === './quran/' && Boolean(process.env['PLAYWRIGHT_BASE_URL'])
    if (route === './quran/' && !hostedReader) await mockQuranContent(page)
    const name = hostedReader ? 'Al-Fatihah' : heading
    await page.goto(route)
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  })
}

test('shows the Study Library question states and guest reader in the embedded catalogue', async ({
  page,
}) => {
  // The embedded catalogue loads the reader's QUL assets from the parent site.
  for (const [story, message] of [
    ['loading', 'Loading your questions…'],
    ['empty', 'No saved questions yet.'],
    ['failure', 'Could not load your questions.'],
    ['signed-out', 'Sign in to save private questions'],
  ] as const) {
    await page.goto(`./storybook/iframe.html?id=study-library--${story}`)
    await expect(page.getByText(message, { exact: true })).toBeVisible()
  }

  await expect(
    page.getByRole('region', { name: 'Mushaf page 320' }),
  ).toBeVisible()
})
