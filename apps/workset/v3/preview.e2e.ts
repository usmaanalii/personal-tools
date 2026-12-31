import { test, expect } from '@playwright/test'

test('the stacked preview opens the local sample without contacting a backend', async ({
  page,
  baseURL,
}) => {
  const external: string[] = []
  await page.route('**/*', (route) => {
    const url = route.request().url()

    if (url.startsWith(String(baseURL))) return route.continue()

    external.push(url)

    return route.abort()
  })

  await page.goto('./')

  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()
  await expect(page.getByText('Sample data · Local only')).toBeVisible()
  expect(external).toEqual([])
})

test('refresh reopens the planned targets without confirming any results', async ({
  page,
}) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Start workout' }).click()
  await expect(
    page.getByRole('heading', { name: 'Lat Pulldown' }),
  ).toBeVisible()

  await page.reload()

  await expect(page.getByText('0 logged')).toBeVisible()
  await expect(page.getByText('50 kg × 6–8', { exact: true })).toHaveCount(3)
})
