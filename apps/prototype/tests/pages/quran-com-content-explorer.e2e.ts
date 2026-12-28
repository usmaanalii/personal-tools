import { expect, test } from '@playwright/test'
import { getMushafWords } from '../reading-navigation'

test('leaves the final line above the collapsed tools on a tall phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./quran-com-content-explorer/?page=19')
  const marker = page.getByRole('button', { name: 'Aayah 2:126', exact: true })
  const bottom = await marker.evaluate(
    (node) => node.getBoundingClientRect().bottom,
  )
  const top = await page
    .getByRole('complementary')
    .evaluate((node) => node.getBoundingClientRect().top)

  expect(bottom).toBeLessThanOrEqual(top)
})

test('keeps the wider opening page clear of the desktop tools', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('./quran-com-content-explorer/')
  const sheet = page.getByRole('region', { name: 'Page 1' })
  await expect(sheet).toBeVisible()
  const edge = await sheet.evaluate(
    (node) => node.getBoundingClientRect().right,
  )
  const tools = await page
    .getByRole('complementary')
    .evaluate((node) => node.getBoundingClientRect().left)

  expect(edge).toBeLessThanOrEqual(tools)
})

test('centres the desktop page when space allows and restores controls from the empty sidebar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 844 })
  await page.goto('./quran-com-content-explorer/?page=19')
  const marker = page.getByRole('button', { name: 'Aayah 2:120', exact: true })
  await marker.click()
  const sheet = page.getByRole('region', { name: 'Page 19' })
  const centre = await sheet.evaluate((node) => {
    const box = node.getBoundingClientRect()

    return box.left + box.width / 2
  })

  expect(centre).toBeCloseTo(720, 0)
  await expect(page.getByRole('button', { name: 'Page menu' })).toBeHidden()

  await page.mouse.click(1430, 420)

  await expect(page.getByRole('button', { name: 'Page menu' })).toBeVisible()
})

test('keeps a full-height page and its printed words stationary as menus toggle on phone and desktop', async ({
  page,
}) => {
  await page.goto('./quran-com-content-explorer/?page=19')
  const sheet = page.getByRole('region', { name: 'Page 19' })
  const first = getMushafWords(sheet).first()
  const toggle = page.getByRole('button', { name: /page controls/ })

  for (const viewport of [
    { width: 390, height: 700 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    await expect(first).toBeVisible()
    const initial = await first.boundingBox()
    const height = await toggle.evaluate(
      (button) => button.getBoundingClientRect().height,
    )

    expect(Math.abs(viewport.height - height)).toBeLessThan(1)

    await page.mouse.click(2, viewport.height / 2)

    await expect(page.getByRole('button', { name: 'Page menu' })).toBeHidden()
    expect(await first.boundingBox()).toEqual(initial)

    await first.click()

    await expect(page.getByText('2:120:1', { exact: true })).toBeInViewport()
    expect(await first.boundingBox()).toEqual(initial)

    await page.getByRole('button', { name: 'Close details' }).click()
  }
})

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

  await getMushafWords(reader).first().click()

  await expect(page.getByText('2:120:1', { exact: true })).toBeInViewport()

  await page.getByRole('button', { name: 'Browse all APIs' }).click()

  await expect(
    page.getByRole('searchbox', { name: 'Search APIs' }),
  ).toBeInViewport()
})
