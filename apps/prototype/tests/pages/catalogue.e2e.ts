import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockQuranContent } from '../prototypes/quran/content-fixture'

test('keeps the selected button story open after reload', async ({ page }) => {
  // Served-app risk: the manager must load its index and iframe assets under the nested prefix.
  await page.goto('./storybook/?path=/story/controls-button--default')
  const preview = page.frameLocator('iframe[title="storybook-preview-iframe"]')
  await expect(
    preview.getByRole('button', { name: 'Check connection', exact: true }),
  ).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Stories' })
    .getByRole('row', { name: 'Retry', exact: true })
    .click()
  await expect(
    preview.getByRole('button', { name: 'Try again', exact: true }),
  ).toBeVisible()
  // Browser risk: Pages has no SPA fallback; query-based deep links must survive a fresh load.
  await page.reload()
  await expect(
    preview.getByRole('button', { name: 'Try again', exact: true }),
  ).toBeVisible()
})

test('opens prototype documentation with working links to each app', async ({
  page,
}) => {
  const destinations = [
    ['Mushaf Reader', 'mushaf-reader', 'prototypes-mushaf-reader'],
    ['QUL Explorer', 'qul-resource-browser', 'prototypes-qul-resource-browser'],
    [
      'Quran Translation & Grammar',
      'quran-translation-grammar',
      'prototypes-quran-reader',
    ],
    [
      'Quran Word & Root Coverage',
      'quran-word-root-coverage',
      'prototypes-quran-word-root-coverage',
    ],
  ] as const

  await page.goto('./storybook/')
  const sidebar = page.getByRole('navigation', { name: 'Stories' })

  await expect(
    sidebar.getByRole('row', { name: /^(Prototypes|Themes)$/ }),
  ).toHaveText(['Prototypes', 'Themes'])
  await expect(
    sidebar.getByRole('row', { name: /^(Foundations|Components)$/ }),
  ).toHaveText(['Foundations', 'Components'])

  const qul = sidebar.getByRole('row', { name: 'QUL Explorer', exact: true })
  const coverage = sidebar.getByRole('row', {
    name: 'Quran Word & Root Coverage',
    exact: true,
  })

  await expect(qul).toBeVisible()
  await expect(coverage).toBeVisible()
  await sidebar
    .getByRole('button', { name: 'Collapse Technology investigations' })
    .click()
  await expect(qul).toBeHidden()
  await expect(coverage).toBeHidden()
  await sidebar
    .getByRole('button', { name: 'Expand Technology investigations' })
    .click()

  const preview = page.frameLocator('iframe[title="storybook-preview-iframe"]')

  for (const [title, route, entryId] of destinations) {
    await sidebar.getByRole('row', { name: title, exact: true }).click()

    await expect(page).toHaveURL(
      (url) => url.searchParams.get('path') === `/docs/${entryId}--docs`,
    )
    await expect(preview.getByRole('heading', { level: 1 })).toHaveText([title])
    const link = preview.getByRole('link', { name: 'Open prototype (new tab)' })
    await expect(link).toHaveAttribute('href', `../${route}/`)
    const url = await link.evaluate((anchor: HTMLAnchorElement) => anchor.href)
    expect((await page.request.get(url)).ok()).toBe(true)
  }
})

test('shows the Mushaf options and page preview on a direct link to the docs', async ({
  page,
}) => {
  // The combined artifact must include the generated entry, prop table and preview assets.
  await page.goto('./storybook/?path=/docs/themes-components-mushafpage--docs')
  const preview = page.frameLocator('iframe[title="storybook-preview-iframe"]')
  await expect(
    preview.getByRole('row', { name: /source.*Defaults to QUL \(1405H\)/ }),
  ).toBeVisible()
  await expect(
    preview.getByRole('row', { name: /highlightedWords.*Controlled list/ }),
  ).toBeVisible()
  await expect(
    preview.getByRole('region', { name: 'Page 3', exact: true }).first(),
  ).toBeVisible()
})

test('links to the original vocabulary audit after reload', async ({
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

test('keeps the shared QUL font loaded after one reader closes', async ({
  page,
}) => {
  await page.goto(
    './storybook/iframe.html?id=themes-components-mushafpage--embedded-readers',
  )
  const wide = page.getByRole('region', { name: 'Reader', exact: true })
  const duplicate = page.getByRole('region', { name: 'Matching page' })
  const final = page.getByRole('region', { name: 'Final page' })
  const reading = wide.getByRole('region', { name: 'Page 302' })
  await expect(reading).toBeVisible()
  await expect(
    duplicate.getByRole('region', { name: 'Page 302' }),
  ).toBeVisible()
  await expect(final.getByRole('region', { name: 'Page 604' })).toBeVisible()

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

test('loads separate fonts for QUL and Foundation on page 1', async ({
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
    name: 'Page 1',
  })
  const qulPage = qul.getByRole('region', { name: 'Page 1' })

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

test('gives page 3 the same dimensions in both editions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(
    './storybook/iframe.html?id=themes-components-mushafpage--foundation-and-qul&args=number:3',
  )

  const pages = page.getByRole('region', { name: 'Page 3', exact: true })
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
    .getByRole('region', { name: 'Page 3' })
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

test('shows Prototypes on direct entry and reload with working Pages links and the Vercel lab URL', async ({
  page,
}) => {
  const heading = page.getByRole('heading', { name: 'Prototypes', exact: true })

  await page.goto('./')
  await expect(heading).toBeVisible()
  await page.reload()
  await expect(heading).toBeVisible()

  const destinations = await page.evaluate(() =>
    Array.from(document.links, (link) => link.href),
  )

  const labUrl = 'https://next-vercel-supabase-app.vercel.app/'
  const pages = destinations.filter((url) => url !== labUrl)

  expect(destinations).toContain(labUrl)
  expect(pages.length).toBeGreaterThan(0)

  await Promise.all(
    pages.map(async (url) => {
      expect(url.startsWith(page.url()), url).toBe(true)

      const response = await page.request.get(url, { maxRedirects: 0 })

      expect(response.status(), url).toBe(200)
      expect(response.headers()['content-type'], url).toMatch(/^text\/html\b/i)
    }),
  )
})

test('shows ./quran-translation-grammar/ on direct entry and reload', async ({
  page,
}) => {
  const hosted = Boolean(process.env['PLAYWRIGHT_BASE_URL'])
  const name = hosted ? 'Al-Fatihah' : 'Al-Fātiḥah'
  const heading = page.getByRole('heading', { name, exact: true })

  if (!hosted) await mockQuranContent(page)

  await page.goto('./quran-translation-grammar/')
  await expect(heading).toBeVisible()
  await page.reload()
  await expect(heading).toBeVisible()
})

test('shows the study question states and guest Mushaf in Storybook', async ({
  page,
}) => {
  // The embedded catalogue loads the reader's QUL assets from the parent site.
  for (const [story, message] of [
    ['loading', 'Loading your questions…'],
    ['empty', 'No saved questions yet.'],
    ['failure', 'Could not load your questions.'],
  ] as const) {
    await page.goto(
      `./storybook/iframe.html?id=quran-questions-recall--${story}`,
    )
    await expect(page.getByText(message, { exact: true })).toBeVisible()
  }

  await page.goto(
    './storybook/iframe.html?id=quran-questions-recall--signed-out',
  )
  await expect(page.getByRole('region', { name: 'Page 320' })).toBeVisible()
  await page.getByRole('button', { name: 'Page menu' }).click()
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
})
