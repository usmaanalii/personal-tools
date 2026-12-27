import { expect, test } from '@playwright/test'

test('reopens page 19 on a phone and reveals the selected word and API catalogue in view', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-explorer/?page=19')
  await page.reload()

  const reader = page.getByRole('region', { name: 'Page 19' })
  await expect(page.getByText('19', { exact: true })).toBeInViewport({
    ratio: 1,
    timeout: 2000,
  })

  await reader.getByRole('button').first().click()

  await expect(page.getByText('2:120:1', { exact: true })).toBeInViewport()

  await page.getByRole('button', { name: 'Browse all APIs' }).click()

  await expect(
    page.getByRole('searchbox', { name: 'Search APIs' }),
  ).toBeInViewport()
})
