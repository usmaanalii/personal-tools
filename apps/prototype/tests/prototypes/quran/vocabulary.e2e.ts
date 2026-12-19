import { expect, test } from '@playwright/test'

test('opens and refreshes the vocabulary reader directly', async ({ page }) => {
  await page.goto('quran-vocabulary/?page=1')

  await expect(
    page.getByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'بِسۡمِ' }).click()
  await expect(page.getByText('In (the) name', { exact: true })).toBeVisible()
})
