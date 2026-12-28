import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { expectNextOnLeft } from '../reading-navigation'

test('turns to the next page on the left and back on the right', async ({
  page,
}) => {
  await page.goto('./qul-explorer/?page=19')
  const next = page.getByRole('button', { name: 'Next page' })
  const previous = page.getByRole('button', { name: 'Previous page' })

  await expectNextOnLeft(next, previous)
  await next.click()
  await expect(page.getByRole('region', { name: 'Page 20' })).toBeVisible()
  await previous.click()
  await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()
})

test('keeps page 19 and the selected word controls in view after a direct load', async ({
  page,
}) => {
  await page.goto('./qul-explorer/?page=19')
  await page.getByRole('button', { name: 'تَرۡضَىٰ', exact: true }).first().click()

  await expect(page.getByText('will be pleased')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Explore', exact: true }),
  ).toBeInViewport()
  await expect(page.getByRole('region', { name: 'Page 19' })).toBeInViewport({
    ratio: 0.99,
  })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})
