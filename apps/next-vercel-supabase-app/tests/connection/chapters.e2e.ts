import { expect, test } from './fixtures'
import AxeBuilder from '@axe-core/playwright'

test('keeps the chapter catalogue after reload and refreshes it with Check again', async ({
  page,
}) => {
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  await page.goto('/')

  await expect(
    page.getByRole('heading', { name: 'Next.js connection lab' }),
  ).toBeVisible()
  const catalogueResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/supabase',
  )
  await page
    .getByRole('button', { name: 'Check connection', exact: true })
    .click()
  expect((await catalogueResponse).ok()).toBe(true)
  const catalogue = page.getByRole('region', { name: 'Quran chapters' })
  const openingChapter = catalogue
    .getByRole('listitem')
    .filter({ hasText: 'Al-Fatihah' })
  await expect(catalogue.getByRole('status')).toHaveText(
    'Quran chapters loaded.',
  )
  await expect(openingChapter).toContainText('7 verses')

  await page.reload()

  await expect(openingChapter).toBeVisible()
  const refreshResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/supabase',
  )

  await catalogue.getByRole('button', { name: 'Check again' }).click()

  expect((await refreshResponse).ok()).toBe(true)
  await expect(openingChapter).toBeVisible()
  await catalogue.getByRole('button', { name: 'Check again' }).press('Tab')
  await expect(
    catalogue.getByRole('region', { name: 'Chapter catalogue' }),
  ).toBeFocused()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport)
  expect(errors).toEqual([])
})
