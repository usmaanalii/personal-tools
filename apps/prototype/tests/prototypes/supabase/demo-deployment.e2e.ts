import { expect, test } from '@playwright/test'

// Deployment smoke: real deployed assets and backend responses.
test('shows chapters from the deployed Supabase function', async ({ page }) => {
  await page.goto('./supabase/')
  await page.getByRole('button', { name: 'Call the API' }).click()
  await expect(page.getByRole('status')).toHaveText('API request succeeded.')
  await expect(
    page
      .getByRole('region', { name: 'Quran chapters' })
      .getByRole('listitem')
      .first(),
  ).toContainText('Al-Fatihah')
})
