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
  const response = await page.goto('./quran-com-mushaf/')
  expect(response?.status()).toBe(404)
})
