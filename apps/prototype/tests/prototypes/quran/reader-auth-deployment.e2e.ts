import { expect, test } from '@playwright/test'

test('offers Google sign-in to guests on the deployed Quran reader', async ({
  page,
}) => {
  await page.goto('./quran-translation-grammar/')
  await expect(page.getByRole('textbox', { name: 'Arabic word' })).toBeVisible()
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await expect(
    page.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeVisible()
})
