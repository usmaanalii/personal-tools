import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { expectNextOnLeft } from '../reading-navigation'

test('keeps the full-size Mushaf in place when both bars hide and return', async ({
  page,
}) => {
  const viewport = { width: 390, height: 700 }
  await page.setViewportSize(viewport)
  await page.goto('./qul-resource-browser/?page=5')
  await expect(page.getByRole('region', { name: 'Page 5' })).toBeVisible()
  const hide = page.getByRole('button', { name: 'Hide page controls' })
  const resources = page.getByRole('region', { name: 'Resources' })
  const tapMargin = () => page.mouse.click(2, viewport.height / 2)
  const initial = await hide.boundingBox()

  await tapMargin()

  const show = page.getByRole('button', { name: 'Show page controls' })
  await expect(resources).toBeHidden()
  expect(await show.boundingBox()).toEqual(initial)
  const height = await show.evaluate(
    (button) => button.getBoundingClientRect().height,
  )
  expect(Math.abs(viewport.height - height)).toBeLessThan(1)
  await expect(show).toBeInViewport({ ratio: 0.99 })

  await tapMargin()

  await expect(resources).toBeVisible()
  expect(await hide.boundingBox()).toEqual(initial)
})

test('tapping the side margin hides the menus and a word brings them back', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('./qul-resource-browser/?page=19')
  const word = page.getByRole('button', { name: 'تَرۡضَىٰ', exact: true }).first()
  await expect(word).toBeVisible()
  const menu = page.getByRole('button', { name: 'Page menu' })

  await page.mouse.click(2, 350)

  await expect(menu).toBeHidden()
  await expect(page.getByRole('region', { name: 'Resources' })).toBeHidden()

  const position = await word.boundingBox()

  await word.click()

  await expect(menu).toBeVisible()
  await expect(page.getByText('will be pleased')).toBeVisible()
  expect(await word.boundingBox()).toEqual(position)
})

test('turns to the next page on the left and back on the right', async ({
  page,
}) => {
  await page.goto('./qul-resource-browser/?page=19')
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
  await page.goto('./qul-resource-browser/?page=19')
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
