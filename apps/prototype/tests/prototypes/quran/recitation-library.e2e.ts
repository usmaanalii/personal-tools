import { expect, test } from '@playwright/test'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'

test('loads and refreshes the selected reference and preserves scroll through player dismissal', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )

  await page.goto('./recitation-library/?ref=2:255')
  const selected = page.getByRole('button', {
    name: '255, 3 recordings',
    pressed: true,
  })

  await expect(selected).toBeVisible()

  await page.reload()

  await expect(selected).toBeVisible()

  await page.setViewportSize({ width: 320, height: 540 })
  await page.getByRole('button', { name: 'Play Sample A' }).click()
  const open = page.getByRole('button', { name: /Open player/ })
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 90))
  const before = await page.evaluate(() => window.scrollY)

  expect(before).toBeGreaterThan(0)

  await open.click()
  await page.getByRole('button', { name: 'Collapse player' }).click()

  await expect(open).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(before)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
  expect(
    requests.filter((url) => /\.onnx|\.tflite|\/models?\//i.test(url)),
  ).toEqual([])
})
