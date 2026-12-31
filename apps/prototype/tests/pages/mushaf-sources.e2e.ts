import { expect, test } from '@playwright/test'
import { getMushafWords } from '../reading-navigation'

test('keeps the first word beside its reference on a phone and restores focus after closing its aayah sources', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-reader/?page=19')
  const sheet = page.getByRole('region', { name: 'Page 19' })
  const word = getMushafWords(sheet).first()
  const strip = page.getByRole('region', { name: 'Selected word' })
  const action = strip.getByRole('button', { name: 'Translation and tafsir' })

  await word.press('Enter')

  const reference = strip.getByText('2:120:1')
  const arabic = strip.getByText('وَلَن')
  const [wordBottom, referenceTop] = await Promise.all([
    arabic.evaluate((node) => node.getBoundingClientRect().bottom),
    reference.evaluate((node) => node.getBoundingClientRect().top),
  ])

  expect(referenceTop).toBeLessThan(wordBottom)

  await action.press('Enter')

  const panel = page.getByRole('dialog', { name: 'Translation and tafsir' })
  await expect(panel).toContainText('Aayah 2:120')
  await expect(
    panel.getByRole('button', { name: 'Close translation and tafsir' }),
  ).toBeFocused()

  await page.keyboard.press('Escape')

  await expect(action).toBeFocused()
  await expect(word).toHaveAttribute('aria-pressed', 'true')
})
