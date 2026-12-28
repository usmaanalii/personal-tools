import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('focuses Previous word after reaching the last word', async ({ page }) => {
  await page.goto(
    'quran-vocabulary-tracker/?page=604&view=word&word=114%3A6%3A2',
  )
  const next = page.getByRole('button', { name: 'Next word' })
  await next.focus()

  await page.keyboard.press('Enter')

  await expect(next).toBeDisabled()
  await expect(
    page.getByRole('button', { name: 'Previous word' }),
  ).toBeFocused()
})

test('focuses Next word after returning to the first word', async ({
  page,
}) => {
  await page.goto('quran-vocabulary-tracker/?page=1')
  await page.getByRole('button', { name: 'بِسۡمِ' }).click()
  await page.getByRole('button', { name: 'Next word' }).click()
  const previous = page.getByRole('button', { name: 'Previous word' })
  await previous.focus()

  await page.keyboard.press('Enter')

  await expect(previous).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Next word' })).toBeFocused()
})

test('opens and refreshes a direct word link', async ({ page }) => {
  await page.goto('quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1')
  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  await expect(dialog).toContainText('In (the) name')

  await page.reload()

  await expect(dialog).toContainText('In (the) name')
})

test('returns guests to the same page after reloading Sign in', async ({
  page,
}) => {
  await page.goto('quran-vocabulary-tracker/?page=19')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.getByRole('link', { name: 'Return to reader' }).click()

  await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()
})

test('restores the position after closing the controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('quran-vocabulary-tracker/?page=19')
  const mushaf = page.getByRole('region', { name: 'Page 19' })
  await expect(mushaf).toBeVisible()
  const before = await mushaf.boundingBox()

  expect(before).not.toBeNull()
  expect((before?.y ?? 0) + (before?.height ?? 0)).toBeLessThanOrEqual(700)

  await page.getByRole('button', { name: 'Show controls' }).press('Enter')

  await expect(
    page.getByRole('button', { name: 'Reading settings' }),
  ).toBeVisible()
  expect((await mushaf.boundingBox())?.width).toBe(before?.width)

  await page.getByRole('button', { name: 'Read', exact: true }).click()

  expect(await mushaf.boundingBox()).toEqual(before)
  await expect(
    page.getByRole('button', { name: 'Show controls' }),
  ).toBeFocused()
})

test('keeps the page in place when the reader heading receives focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('quran-vocabulary-tracker/?page=19')
  const mushaf = page.getByRole('region', { name: 'Page 19' })
  await expect(mushaf).toBeVisible()
  const before = await mushaf.boundingBox()

  await page.getByRole('heading', { name: 'Quran Vocabulary Tracker' }).focus()

  expect(await mushaf.boundingBox()).toEqual(before)
})

test('restores selected words through history across pages', async ({
  page,
}) => {
  await page.goto('quran-vocabulary-tracker/?page=1')
  const word = page.getByRole('button', { name: 'ٱلضَّآلِّينَ' })
  await word.click()
  await page.getByRole('button', { name: 'Next word' }).click()
  await expect(page.getByText('Surah 2, aayah 1')).toBeVisible()

  await page.goBack()

  await expect(page).toHaveURL(/page=1/)
  await expect(
    page.getByRole('dialog', { name: 'Word meaning' }),
  ).toContainText('ٱلضَّآلِّينَ')

  await page.goForward()

  await expect(page).toHaveURL(/page=2/)
  await expect(page.getByText('Surah 2, aayah 1')).toBeVisible()
})

test('returns focus to the selected word on Escape from Word details', async ({
  page,
}) => {
  await page.goto('quran-vocabulary-tracker/?page=1')
  const word = page.getByRole('button', { name: 'بِسۡمِ' })
  await word.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  const next = dialog.getByRole('button', { name: 'Next word' })
  const accessibility = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .analyze()

  expect(accessibility.violations).toEqual([])

  await next.focus()
  await page.keyboard.press('Escape')

  await expect(dialog).toBeHidden()
  await expect(word).toBeFocused()
})

test('returns focus to the first word on the next page when details close', async ({
  page,
}) => {
  await page.goto('quran-vocabulary-tracker/?page=1')
  const firstPage = page.getByRole('region', { name: 'Page 1' })
  await firstPage.getByRole('button', { name: 'ٱلضَّآلِّينَ' }).click()

  await page.getByRole('button', { name: 'Next word' }).click()
  await expect(page).toHaveURL(/page=2/)
  await page.getByRole('button', { name: 'Close word details' }).click()

  const secondPage = page.getByRole('region', { name: 'Page 2' })
  await expect(secondPage.getByRole('button', { name: 'الٓمٓ' })).toBeFocused()
})

test('highlights only the current word as lookup moves through the Mushaf', async ({
  page,
}) => {
  await page.goto('quran-vocabulary-tracker/?page=1')
  const first = page.locator('button').filter({ hasText: /^بِسۡمِ$/ })
  const second = page.locator('button').filter({ hasText: /^ٱللَّهِ$/ })
  await first.click()

  await page.getByRole('button', { name: 'Next word' }).click()

  await expect(second).toHaveAttribute('aria-pressed', 'true', {
    timeout: 3000,
  })
  await expect(first).toHaveAttribute('aria-pressed', 'false')
})

test('opens and refreshes the vocabulary reader directly', async ({ page }) => {
  await page.goto('quran-vocabulary-tracker/?page=1')

  await expect(page.getByRole('region', { name: 'Page 1' })).toBeVisible()

  await page.reload()

  await expect(page.getByRole('region', { name: 'Page 1' })).toBeVisible()

  await page.getByRole('button', { name: 'بِسۡمِ' }).click()

  await expect(page.getByText('In (the) name', { exact: true })).toBeVisible()
})
