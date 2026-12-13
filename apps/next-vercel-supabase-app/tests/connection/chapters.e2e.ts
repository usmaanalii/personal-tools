import { expect, test } from './fixtures'
import AxeBuilder from '@axe-core/playwright'

test('shows the chapter catalogue after reload and Check connection', async ({
  page,
}) => {
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  await page.goto('/')
  await page.reload()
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
  await expect(catalogue.getByRole('status')).toHaveText(
    'Quran chapters loaded.',
  )
  await expect(
    catalogue.getByRole('listitem').filter({ hasText: 'Al-Fatihah' }),
  ).toContainText('7 verses')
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
