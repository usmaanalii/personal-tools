import { expect, test } from '@playwright/test'

test('keeps the page number through history and refresh from a legacy source link', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })

  const response = await page.goto('./mushaf-reader/?source=quran-com')

  expect(response?.status()).toBe(200)
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await page.getByRole('button', { name: 'Page menu' }).press('Enter')
  await expect(
    page.getByRole('button', { name: 'Reading settings Strict Mushaf' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/mushaf-reader\/$/)
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page).toHaveURL(/\?page=2$/)
  await page.goBack()
  await expect(page.getByRole('region', { name: 'Page 1' })).toBeVisible()
  await page.goForward()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Page 2' })).toBeVisible()
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')

  await page.getByRole('link', { name: 'Home' }).click()
  await page.getByRole('link', { name: /Mushaf Reader/ }).click()
  await expect(page).toHaveURL(/\/personal-tools\/mushaf-reader\/$/)
})

test('restores the last page after refresh and a return from Sign in', async ({
  page,
}) => {
  await page.goto('./mushaf-reader/?page=302')
  const dense = page.getByRole('region', { name: 'Page 302' })
  await dense.getByRole('button').first().click()
  await expect(
    page
      .getByRole('region', { name: 'Selected word' })
      .getByText('18:75:1', { exact: true }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await page.getByRole('spinbutton', { name: 'Page number' }).fill('604')
  await page.getByRole('button', { name: 'Go' }).click()
  await expect(page).toHaveURL(/\/mushaf-reader\/\?page=604$/)
  await page.reload()

  await expect(page.getByRole('region', { name: 'Page 604' })).toBeVisible()
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled()

  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('link', { name: 'Return to reader' }).click()

  await expect(page).toHaveURL(/\/mushaf-reader\/\?page=604$/)
  await expect(page.getByRole('region', { name: 'Page 604' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
})
