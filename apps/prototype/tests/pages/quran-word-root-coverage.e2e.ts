import { expect, test } from '../infrastructure/accessibility'

test('copies diagnostics offline and reopens coverage by keyboard after a failed download', async ({
  page,
  context,
  expectNoAxeViolations,
}) => {
  const width = 320
  await page.setViewportSize({ width, height: 640 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.route(
    '**/assets/quran-word-root-coverage-*.js',
    (route) => route.abort(),
    { times: 1 },
  )

  await page.goto('./quran-word-root-coverage/')

  const retry = page.getByRole('button', { name: 'Try again' })
  const copy = page.getByRole('button', { name: 'Copy diagnostics' })
  await expect(retry).toBeFocused()
  await expectNoAxeViolations()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  )

  const home = page.getByRole('link', { name: 'Back to tools' })

  for (const action of [retry, home, copy]) {
    await expect(action).toBeInViewport({ ratio: 1 })
    expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  }

  await context.setOffline(true)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(copy).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(page.getByRole('status')).toHaveText('Diagnostics copied.')
  await expect(copy).toBeFocused()
  const summary = await page.evaluate(() => navigator.clipboard.readText())
  expect(summary).toContain('Tool quran-word-root-coverage')
  expect(summary).toContain('Operation load-tool')
  expect(summary).toMatch(/^Build [a-f0-9]{40}$/m)

  await context.setOffline(false)
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(retry).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(
    page.getByRole('table', { name: 'Dictionary coverage' }),
  ).toBeVisible()
})

test('opens the coverage page directly and after refresh', async ({ page }) => {
  await page.goto('./quran-word-root-coverage/')
  await expect(
    page.getByRole('table', { name: 'Dictionary coverage' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Quran Word & Root Coverage' }),
  ).toBeVisible()
})

test('keeps keyboard lookup results within a 320px screen', async ({
  page,
  expectNoAxeViolations,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route(
    '**/functions/v1/quran-reader/v3/word-root-coverage?*',
    (route) => {
      const params = new URL(route.request().url()).searchParams
      if (params.get('mode') !== 'word' || params.get('query') !== 'أظلم')
        return route.fulfill({ status: 404 })

      return route.fulfill({
        json: {
          mode: 'word',
          total: 1,
          nextCursor: null,
          items: [
            {
              chapter: 2,
              verse: 20,
              position: 11,
              spelling: 'أَظْلَمَ',
              analyses: [
                {
                  segment: 1,
                  root: 'ظلم',
                  lemma: 'أَظْلَمَ',
                  lane: { status: 'indexed', basis: 'root', count: 2 },
                  mufradat: { status: 'missing' },
                },
              ],
            },
          ],
        },
      })
    },
  )
  await page.goto('./quran-word-root-coverage/')
  const query = page.getByRole('textbox', { name: 'Arabic query' })
  await query.fill('أظلم')
  await query.press('Enter')
  await expect(page.getByText('2:20, word 11')).toBeVisible()
  await expect(query).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
  await expectNoAxeViolations()
})
