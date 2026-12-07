import { expect, test } from '@playwright/test'

test('opens a real Mushaf page, selects a word, and refreshes the next page', async ({
  page,
}) => {
  await page.goto('./')
  await page.getByRole('link', { name: /Mushaf layout lab/ }).click()
  await expect(page).toHaveURL(/\/personal-tools\/mushaf\/$/)

  const opening = page.getByRole('region', {
    name: 'Mushaf page 1',
    exact: true,
  })
  const word = opening.getByRole('button', { name: 'بِسۡمِ', exact: true })
  await word.press('Enter')
  const details = page.getByRole('region', { name: 'Selected word' })
  await expect(details.getByText('1:1:1', { exact: true })).toBeVisible()
  await details
    .getByRole('button', { name: 'Close word details' })
    .press('Escape')
  await expect(word).toBeFocused()

  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  const number = page.getByRole('spinbutton', { name: 'Page number' })
  await number.fill('302')
  await number.press('Enter')
  const dense = page.getByRole('region', {
    name: 'Mushaf page 302',
    exact: true,
  })
  await expect(dense.getByRole('button').first()).toBeVisible()

  await page.getByRole('button', { name: 'Next page' }).click()
  const next = page.getByRole('region', {
    name: 'Mushaf page 303',
    exact: true,
  })
  await expect(next.getByRole('button').first()).toBeVisible()
  await page.reload()

  await expect(next.getByRole('button').first()).toBeVisible()
  await expect(details).toHaveCount(0)
})
