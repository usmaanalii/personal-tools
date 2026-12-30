import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockQuranContent } from './content-fixture'

test('loads more Lane entries and links the expanded Mufradāt entry to its source', async ({
  page,
}, testInfo) => {
  await mockQuranContent(page)
  const requests: string[] = []
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname.endsWith('/chapters/2/verses/2/words/2')
    )
      requests.push(request.url())
  })
  await page.goto('./quran-translation-grammar/')
  const field = page.getByRole('textbox', { name: 'Arabic word' })
  await field.fill('ٱلْكِتَٰبُ')
  await field.press('Enter')
  const dialog = page.getByRole('main')
  await dialog.getByRole('tab', { name: 'Lane’s' }).click()
  await expect(
    dialog.getByText('2 entries match this reading so far'),
  ).toBeVisible()
  await expect(dialog.getByRole('article')).toHaveCount(0)
  await dialog.getByRole('button', { name: /^1 A thing/ }).click()
  await expect(dialog.getByRole('article')).toHaveCount(1)
  await dialog.getByRole('button', { name: /^2 .*The ceremony/ }).click()
  await expect(dialog.getByRole('article').first()).toHaveAccessibleDescription(
    'Entry n36634',
  )
  await expect(dialog.getByRole('article').last()).toHaveAccessibleDescription(
    'Entry n42947',
  )
  await dialog.getByText('Related entries (10) so far').click()
  await expect(dialog.getByRole('article')).toHaveCount(12)
  expect(requests).toHaveLength(1)
  await dialog.getByRole('button', { name: 'Load more Lane entries' }).click()
  await expect(dialog.getByRole('article')).toHaveCount(22)
  expect(requests).toHaveLength(2)
  expect(new URL(requests[1] ?? '').searchParams.has('laneCursor')).toBe(true)
  // Checks provenance survives browser continuation and the second backend page.
  const lastEntry = dialog.getByRole('article').last()
  await expect(lastEntry.getByText(/Related to root/)).toHaveText(
    'Related to root · كتب',
  )
  await lastEntry.getByRole('heading').scrollIntoViewIfNeeded()
  await page.screenshot({
    path: testInfo.outputPath('lane-root-provenance.png'),
  })
  await dialog.getByRole('tab', { name: 'Mufradāt' }).click()
  const article = dialog.getByRole('article', { name: 'كتب' })
  await expect(article).toBeVisible()
  expect(requests).toHaveLength(2)
  await article.getByRole('button', { name: 'Read more' }).click()
  await dialog.getByText('Where this appears').click()
  await expect(
    dialog.getByRole('link', { name: 'OpenITI original · jk-l13005' }),
  ).toHaveAttribute('href', /#L13005-L13094$/)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.screenshot({
    path: testInfo.outputPath('expanded-dictionaries.png'),
  })
})
