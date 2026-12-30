import { expect, test } from '@playwright/test'

test('shows live word data, dictionary provenance and the corpus notice after reloading Quran Word Sources', async ({
  page,
}) => {
  await page.goto('./quran-translation-grammar/')
  const example = page.getByRole('button', { name: 'Try بسم' })
  await expect(example).toBeVisible()
  await page.reload()
  await example.click()
  await expect(page.getByText('In (the) name', { exact: true })).toBeVisible()
  await expect(page.getByText('Stem · Noun')).toBeVisible()

  await page.getByRole('tab', { name: 'Lane’s' }).click()
  const entry = page.getByRole('article').first()
  await expect(entry.getByText(/Lemma match/)).toHaveText('Lemma match · ٱسْم')

  await page.getByRole('tab', { name: 'Mufradāt' }).click()
  await expect(page.getByRole('article', { name: 'سما' })).toBeVisible()

  await page.getByText('Translations and tafsir').click()
  await page
    .getByRole('combobox', { name: 'Translation' })
    .selectOption('Saheeh International')
  await expect(
    page
      .getByRole('region', { name: 'Translation' })
      .getByRole('article')
      .first(),
  ).toBeVisible()

  const sources = page.getByRole('region', { name: 'Sources' })
  await expect(
    sources.getByRole('link', { name: 'Quranic Arabic Corpus v0.4' }),
  ).toBeVisible()
  await sources.getByRole('link', { name: 'Data notices' }).click()
  await expect(page).toHaveURL(/\/personal-tools\/quran-data\/NOTICE\.txt$/)
  await expect(page.getByText(/Copyright \(C\) 2011 Kais Dukes/)).toBeVisible()
})
