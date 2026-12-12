import { expect, test } from '@playwright/test'

test('opens the legacy Quran.com link and restores the selected source on Back, Forward and refresh', async ({
  page,
}) => {
  test.skip(process.env.VITE_QURAN_COM_MUSHAF_PREVIEW !== 'true')

  await page.setViewportSize({ width: 390, height: 844 })

  const response = await page.goto('./quran-com-mushaf/')

  expect(response?.status()).toBe(200)
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  const source = page.getByRole('combobox', { name: 'Mushaf source' })
  await expect(source).toHaveValue('quran-com')
  await source.selectOption('tarteel')
  await expect(page).toHaveURL(/source=tarteel/)
  await page.goBack()
  await expect(source).toHaveValue('quran-com')
  await page.goForward()
  await expect(source).toHaveValue('tarteel')
  await page.reload()
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await expect(source).toHaveValue('tarteel')

  await page.getByRole('link', { name: /All prototypes/ }).click()
  await page.getByRole('link', { name: /Mushaf layout lab/ }).click()
  await expect(page).toHaveURL(/\/personal-tools\/mushaf\/$/)
})

test('omits the optional legacy Quran.com route from the default Pages build', async ({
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

  await page.goto('./mushaf/?source=quran-com&page=302')
  const dense = page.getByRole('region', { name: 'Mushaf page 302' })
  await dense.getByRole('button').first().click()
  await expect(
    page
      .getByRole('region', { name: 'Selected word' })
      .getByText('18:75:1', { exact: true }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await page.getByRole('spinbutton', { name: 'Page number' }).fill('604')
  await page.getByRole('button', { name: 'Go' }).click()
  await expect(page).toHaveURL(/\/mushaf\/\?source=quran-com&page=604$/)
  await page.reload()

  await expect(
    page.getByRole('region', { name: 'Mushaf page 604' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled()
})
