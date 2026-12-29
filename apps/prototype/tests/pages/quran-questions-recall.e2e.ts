import { expect, test } from '@playwright/test'
import { expectNextOnLeft } from '../reading-navigation'

test.use({ viewport: { width: 390, height: 844 } })

test('keeps the printed study page above the bottom row when hiding and restoring navigation', async ({
  page,
}) => {
  await page.goto('./quran-questions-recall/?page=121')
  const sheet = page.getByRole('region', { name: 'Page 121' })
  await expect(sheet).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const bounds = await sheet.boundingBox()
  const menu = page.getByRole('button', { name: 'Page menu' })
  const row = await menu.boundingBox()

  if (!bounds || !row) throw new Error('Missing study page or menu')

  expect(bounds.y + bounds.height).toBeLessThanOrEqual(row.y)
  const jump = page.getByRole('button', { name: 'Page 121, jump to page' })
  const centre = await jump.boundingBox()

  if (!centre) throw new Error('Missing page number')

  expect(centre.x + centre.width / 2).toBeCloseTo(195, 0)
  expect(centre.y).toBeCloseTo(row.y, 0)
  await expect(menu).toBeInViewport({ ratio: 1 })
  await expectNextOnLeft(
    page.getByRole('button', { name: 'Next page' }),
    page.getByRole('button', { name: 'Previous page' }),
  )

  for (const action of ['Hide', 'Show']) {
    await page
      .getByRole('button', { name: `${action} page controls` })
      .press('Enter')
    await expect(menu).toHaveCount(action === 'Hide' ? 0 : 1)
    expect(await sheet.boundingBox()).toEqual(bounds)
  }
})

test('shows highlighted verses from a compact search button beside the phrase field', async ({
  page,
}) => {
  await page.goto('./quran-questions-recall/?page=121')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const input = page.getByRole('textbox', {
    name: 'Arabic phrase or passage reference',
  })

  const search = page.getByRole('button', { name: 'Find similar passages' })

  await input.fill('من')
  const field = await input.boundingBox()
  const button = await search.boundingBox()

  if (!field || !button) throw new Error('Missing passage search controls')

  expect(button.y).toBeCloseTo(field.y, 0)
  expect(button.x).toBeGreaterThanOrEqual(field.x + field.width)
  expect(button.width).toBe(44)
  expect(button.height).toBe(44)

  await search.click()

  const verse = page.getByRole('button', { name: /17:1$/ })
  await expect(verse.locator('mark')).toHaveText(['مِّنَ', 'مِنۡ'])
})

test('reopens the chosen study page after a page jump and refresh', async ({
  page,
}) => {
  await page.goto('./quran-questions-recall/?page=121')

  await page.getByRole('button', { name: 'Page 121, jump to page' }).click()
  await page.getByRole('spinbutton', { name: 'Page number' }).fill('123')
  await page.getByRole('button', { name: 'Go', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Page 123' })).toBeVisible()
  await page.reload()

  await expect(page.getByRole('region', { name: 'Page 123' })).toBeVisible()
})

test('restores the chosen Adaptive text size after reloading the study page', async ({
  page,
}) => {
  await page.goto('./quran-questions-recall/?page=121')
  const menu = page.getByRole('button', { name: 'Page menu' })
  const settings = page.getByRole('button', { name: /Reading settings/ })
  await menu.click()
  await settings.click()
  await page.getByRole('button', { name: 'Adaptive' }).click()
  await page.getByRole('button', { name: 'Increase text size' }).click()
  await page.getByRole('button', { name: 'Done' }).click()

  await page.reload()
  await menu.click()
  await settings.click()

  await expect(page.getByRole('slider', { name: 'Text size' })).toHaveValue(
    '110',
  )
})

test('opens and reloads the Quran Questions & Recall page and a private question link on Pages', async ({
  page,
}) => {
  await page.goto('./mushaf-reader/?page=320')
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await page.getByRole('link', { name: 'Study this page' }).press('Enter')

  const mushaf = page.getByRole('region', { name: 'Page 320' })
  await expect(mushaf).toBeVisible()
  await page.reload()
  await expect(mushaf).toBeVisible()

  const questionId = '21700000-0000-4000-8000-000000000001'
  const detailUrl = new URL(`?question=${questionId}`, page.url())
  await page.goto(detailUrl.href)
  await page.reload()

  await page.getByRole('button', { name: 'Page menu' }).click()
  const signIn = page.getByRole('link', { name: 'Sign in' })
  await expect(signIn).toBeVisible()
  const href = await signIn.getAttribute('href')
  const destination = new URL(href ?? '', page.url())
  expect(destination.searchParams.get('returnTo')).toBe(
    detailUrl.pathname + detailUrl.search,
  )
})
