import { expect, test } from '@playwright/test'

test('opens and refreshes the separate Quran.com Mushaf page under the Pages prefix', async ({
  page,
}) => {
  test.skip(process.env.VITE_QURAN_COM_MUSHAF_PREVIEW !== 'true')

  await page.setViewportSize({ width: 390, height: 844 })

  const response = await page.goto('./quran-com-mushaf/')

  expect(response?.status()).toBe(200)
  const heading = page.getByRole('heading', { name: 'Quran.com Mushaf lab' })
  await expect(heading).toBeVisible()
  await page.reload()
  await expect(heading).toBeVisible()

  await page.getByRole('link', { name: /All playground pages/ }).click()
  await page.getByRole('link', { name: /Quran.com Mushaf lab/ }).click()

  await expect(page).toHaveURL(/\/personal-tools\/quran-com-mushaf\/$/)
  await expect(heading).toBeVisible()
})

test('keeps the local Quran.com Mushaf lab out of the default Pages build', async ({
  page,
}) => {
  test.skip(process.env.VITE_QURAN_COM_MUSHAF_PREVIEW === 'true')

  await page.goto('./')

  await expect(
    page.getByRole('link', { name: /Quran.com Mushaf lab/ }),
  ).toHaveCount(0)
  const response = await page.request.get('./quran-com-mushaf/')
  expect(response.status()).toBe(404)
})

test('opens a numbered Mushaf link and keeps the chosen last page after reload', async ({
  page,
}) => {
  test.skip(!process.env.VITE_QURAN_COM_MUSHAF_HOSTED_URL?.endsWith('/pages/1'))

  await page.goto('./')
  await expect(
    page.getByRole('link', { name: /Quran\.com Mushaf lab/ }),
  ).toContainText('select words')

  await page.goto('./quran-com-mushaf/?page=302')
  const dense = page.getByRole('region', { name: 'Mushaf page 302' })
  await dense.getByRole('button').first().click()
  await expect(
    page
      .getByRole('region', { name: 'Selected word' })
      .getByText('18:75:1', { exact: true }),
  ).toBeVisible()

  await page.getByRole('spinbutton', { name: 'Page number' }).fill('604')
  await page.getByRole('button', { name: 'Go' }).click()
  await expect(page).toHaveURL(/\/quran-com-mushaf\/\?page=604$/)
  await page.reload()

  await expect(
    page.getByRole('region', { name: 'Mushaf page 604' }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled()
})
