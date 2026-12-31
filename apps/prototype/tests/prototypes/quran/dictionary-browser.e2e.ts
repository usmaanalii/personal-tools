import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockQuranContent } from './content-fixture'

test('switches sources by keyboard and opens the Lane entry for the selected occurrence', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.goto('./quran-translation-grammar/')
  await page.getByRole('button', { name: 'Try بسم' }).click()
  await expect(page.getByText('In (the) name')).toBeVisible()

  await page.getByRole('tab', { name: 'Grammar' }).press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Hans Wehr' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  const lane = page.getByRole('tab', { name: 'Lane’s' })
  await expect(lane).toBeFocused()
  await lane.press('Enter')

  const entry = page.getByRole('article').first()
  await expect(entry.getByText(/Lemma match/)).toHaveText('Lemma match · ٱسْم')
  await entry.getByText('More from Lane', { exact: true }).click()
  await expect(entry.getByText('name', { exact: true }).first()).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})
