import { expect, test } from '@playwright/test'

test('opens an API operation from the Pages reference and refreshes its direct link', async ({
  page,
}) => {
  const operation = 'Read a numbered Mushaf page'
  const heading = page.getByRole('heading', { name: operation, exact: true })
  const revision = process.env['GITHUB_SHA'] ?? '[a-f0-9]{40}'

  const response = await page.goto('./api-docs/')

  expect(response?.status()).toBe(200)
  await expect(
    page.getByText(new RegExp(`Source revision: ${revision}`)),
  ).toBeVisible()

  await page.getByRole('button', { name: /Open Search/ }).click()
  const search = page.getByRole('combobox')
  await search.fill(operation)
  await page.getByRole('option', { name: new RegExp(operation) }).click()

  await expect(heading).toBeVisible()
  await expect(page).toHaveURL(/\/personal-tools\/api-docs\/#.+/)

  await page.reload()

  await expect(heading).toBeInViewport()
  await expect(
    page.getByRole('link', { name: 'Download OpenAPI Document' }),
  ).toHaveAttribute('href', /(?:^|\/)openapi\.json$/)
})
