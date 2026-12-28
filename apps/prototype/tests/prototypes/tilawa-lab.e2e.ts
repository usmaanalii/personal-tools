import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('opens New take offline even if setup receives an outdated page', async ({
  page,
  context,
}) => {
  await page.goto('./tilawa-lab/')
  await context.route('**/tilawa-lab/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<div id="root"></div><script type="module" src="../assets/retired.js"></script>',
    }),
  )

  await page.evaluate(async () => {
    await navigator.serviceWorker.register('./offline.js')
    await navigator.serviceWorker.ready
  })

  await context.unroute('**/tilawa-lab/')
  await context.setOffline(true)
  await page.reload()

  await expect(page.getByRole('heading', { name: 'New take' })).toBeVisible()
})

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
