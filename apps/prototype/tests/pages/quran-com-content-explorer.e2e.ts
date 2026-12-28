import { expect, test } from '@playwright/test'

test('opens the icon-only page menu on a phone and shows its label on desktop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./quran-com-content-explorer/')
  const menu = page.getByRole('button', { name: 'Page menu' })
  const label = menu.getByText('Menu', { exact: true })

  await expect(menu).toBeVisible()
  await expect(label).toBeHidden()

  await menu.press('Enter')

  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()

  await page.keyboard.press('Escape')

  await expect(menu).toBeFocused()

  await page.setViewportSize({ width: 1280, height: 900 })

  await expect(label).toBeVisible()
})

test('keeps Browse all APIs on one line and the menu fully in view at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('./quran-com-content-explorer/')
  const browse = page.getByRole('button', { name: 'Browse all APIs' })

  const lines = await browse.evaluate((button) => {
    const range = document.createRange()
    range.selectNodeContents(button)

    return range.getClientRects().length
  })

  expect(lines).toBe(1)
  await expect(page.getByRole('button', { name: 'Page menu' })).toBeInViewport({
    ratio: 1,
  })
})

test('reopens page 19 on a phone and reveals the selected word and API catalogue in view', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./quran-com-content-explorer/?page=19')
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
