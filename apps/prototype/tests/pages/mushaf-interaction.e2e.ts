import { expect, test } from '@playwright/test'

test('opens and refreshes the interaction lab and keeps the word in place on activation', async ({
  page,
}) => {
  await page.goto('./')
  await expect(
    page.getByRole('link', { name: /Mushaf interaction lab/ }),
  ).toHaveAttribute('href', /\/mushaf-interaction\/$/)
  await page.goto('./mushaf-interaction/')
  const reading = page.getByRole('region', { name: 'Mushaf page 1' })
  const word = reading.getByRole('button', { name: 'بِسۡمِ', exact: true })
  await expect(word).toBeVisible()
  const before = await word.boundingBox()

  await word.press('Enter')
  await expect(word).toHaveAttribute('aria-pressed', 'true')
  expect(await word.boundingBox()).toEqual(before)

  await page.reload()
  await expect(word).toHaveAttribute('aria-pressed', 'false')
})
