import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockQuranContent } from './content-fixture'

test('fits the occurrence picker beside the word and all four tabs at 320px and returns focus from Mufradāt sources', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('./quran-translation-grammar/')
  await page.getByRole('tab', { name: 'Mufradāt' }).click()
  await page.getByRole('button', { name: 'Try بسم' }).click()
  const article = page.getByRole('article', { name: 'سما' })
  await expect(article).toBeVisible()

  const picker = page.getByRole('combobox', { name: 'Occurrences of بسم' })
  const [control, word] = await Promise.all([
    picker.boundingBox(),
    page.getByRole('heading', { name: 'بِسْمِ' }).boundingBox(),
  ])

  if (!control || !word) throw new Error('Missing word or occurrence picker')

  expect(control.height).toBeGreaterThanOrEqual(44)
  expect(control.x + control.width).toBeLessThanOrEqual(word.x)
  expect(control.y + control.height).toBeGreaterThan(word.y)
  expect(control.y).toBeLessThan(word.y + word.height)

  const tabs = await page.getByRole('tab').evaluateAll((elements) =>
    elements.map((element) => {
      const { y, height } = element.getBoundingClientRect()

      return { y, height }
    }),
  )
  expect(tabs).toHaveLength(4)
  expect(new Set(tabs.map((tab) => tab.y)).size).toBe(1)
  expect(tabs.every((tab) => tab.height >= 44)).toBe(true)

  await article.getByRole('button', { name: 'Read more' }).click()
  await expect(
    article.getByText(/والاسم ما يعرف به ذات الشيء وأصله سمو/),
  ).toBeVisible()
  const sources = page.getByRole('button', { name: 'Source pages' })
  await sources.click()
  const references = page.getByRole('dialog', { name: 'Source pages' })
  await expect(
    references.getByRole('link', { name: 'CC BY-NC-SA 4.0' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sources).toBeFocused()
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})
