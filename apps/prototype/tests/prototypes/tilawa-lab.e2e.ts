import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('offers setup again after a failed download and an offline refresh', async ({
  page,
  context,
}) => {
  await page.route('https://tilawa.dev/**', (route) => route.abort())
  await page.goto('./tilawa-lab/')
  const prepare = page.getByRole('button', { name: 'Prepare offline' })

  await prepare.click()
  await expect(page.getByRole('alert')).toContainText(
    'Could not prepare Tilawa',
  )
  await context.setOffline(true)
  await page.reload()

  await expect(prepare).toBeEnabled()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('Offline ready')).toHaveCount(0)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  const result = await new AxeBuilder({ page }).include('main').analyze()

  expect(result.violations.map((item) => item.id)).toEqual([])
})
