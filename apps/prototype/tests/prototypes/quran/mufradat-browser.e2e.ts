import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockQuranContent } from './content-fixture'

// Production frontend under /personal-tools/ and actual local Deno route with
// pinned reference assets. Verse content is a fixture; hosted Supabase is unverified.
test('fits the word tabs in one row at 320px and keeps the summary visible while reading Mufradāt', async ({
  page,
}, testInfo) => {
  await mockQuranContent(page)
  const requests: string[] = []
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname ===
      '/functions/v1/quran-reader/v3/chapters/1/verses/1/words/1'
    )
      requests.push(request.url())
  })
  await page.goto('./quran-translation-grammar/')
  await page.reload()
  await page.getByRole('button', { name: 'بِسْمِ · 1:1:1' }).click()
  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  await expect.poll(() => requests.length).toBe(1)
  await dialog.getByRole('tab', { name: 'Mufradāt' }).click()
  const article = dialog.getByRole('article', { name: 'سما' })
  await expect(article).toBeVisible()
  await article.getByRole('button', { name: 'Read full Arabic entry' }).click()
  const panel = dialog.getByRole('tabpanel', { name: 'Mufradāt' })
  await expect(
    article.getByText(/والاسم ما يعرف به ذات الشيء وأصله سمو/),
  ).toBeVisible()
  expect(requests).toHaveLength(1)
  await page.setViewportSize({ width: 320, height: 568 })
  const grammar = await dialog
    .getByRole('tab', { name: 'Grammar' })
    .boundingBox()

  for (const name of ['Grammar', 'Hans Wehr', 'Lane’s', 'Mufradāt']) {
    const tab = dialog.getByRole('tab', { name })

    expect((await tab.boundingBox())?.y).toBe(grammar?.y)
    expect(
      await tab.evaluate((element) => {
        const range = document.createRange()
        range.selectNodeContents(element)
        return range.getClientRects().length
      }),
    ).toBe(1)
  }
  await panel.focus()
  await panel.press('End')
  await dialog.getByText('Where this appears').click()
  await panel.focus()
  await panel.press('End')
  await expect(
    dialog.getByRole('link', { name: 'CC BY-NC-SA 4.0' }),
  ).toBeInViewport()
  const sources = dialog.getByRole('button', { name: 'Source pages' })
  await expect(sources).toBeInViewport()
  await sources.click()
  const references = page.getByRole('dialog', { name: 'Source pages' })
  await expect(
    references.getByRole('link', { name: 'CC BY-NC-SA 4.0' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sources).toBeFocused()
  await expect(
    dialog.getByRole('group', { name: 'Word summary' }),
  ).toBeInViewport()
  await expect(
    dialog.getByRole('button', { name: 'Close word meaning' }),
  ).toBeInViewport()
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true)
  const accessibility = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .analyze()
  expect(accessibility.violations).toEqual([])
  await panel.press('Home')
  await expect(article.getByRole('heading', { name: 'سما' })).toBeInViewport()
  await page.screenshot({ path: testInfo.outputPath('mufradat-mobile.png') })
  await page.setViewportSize({ width: 740, height: 360 })
  await panel.focus()
  await panel.press('End')
  await expect(
    dialog.getByRole('group', { name: 'Word summary' }),
  ).toBeInViewport()
  await expect(
    dialog.getByRole('button', { name: 'Next word' }),
  ).toBeInViewport()
  await dialog.getByRole('button', { name: 'Close word meaning' }).click()
  await expect(page.getByRole('button', { name: 'بِسْمِ · 1:1:1' })).toBeFocused()
})
