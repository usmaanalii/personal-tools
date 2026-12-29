import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('reopens Hifdh Companion with both QUL heading fonts offline after visiting Tilawa Lab', async ({
  page,
  context,
}) => {
  await page.goto('./tilawa-lab/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('./offline.js')
    await navigator.serviceWorker.ready
  })
  await page.goto('./hifdh-companion/')
  const prepare = page.getByRole('button', { name: 'Prepare offline' })
  await expect(prepare).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('./offline.js')
    await navigator.serviceWorker.ready
  })

  await context.setOffline(true)
  await page.reload()

  await expect(
    page.getByRole('heading', { name: 'Hifdh Companion' }),
  ).toBeVisible()
  await expect(prepare).toBeEnabled()
  const fonts = await page.evaluate(async () => {
    const loaded = await Promise.all([
      document.fonts.load('24px QulTitleV1'),
      document.fonts.load('24px QulTitleV2'),
    ])

    return loaded.flat().map((font) => font.family)
  })

  expect(fonts).toEqual(['QulTitleV1', 'QulTitleV2'])
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
  const audit = await new AxeBuilder({ page }).include('main').analyze()

  expect(audit.violations.map((item) => item.id)).toEqual([])
  await page.goto('./tilawa-lab/')
  await expect(page.getByRole('heading', { name: 'New take' })).toBeVisible()
})
