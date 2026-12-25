import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mockQuranContent } from './content-fixture'

test('opens the Quran reader from the homepage by keyboard', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.goto('./')

  await expect(page.getByRole('heading', { name: 'Prototypes' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Prototypes' })).toBeVisible()
  // Browser risk: production styles, native Tab order and Enter navigation at both viewport sizes.
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true)

  await page.keyboard.press('Tab')
  const pageMenu = page.getByRole('button', {
    name: 'Page menu',
    expanded: false,
  })
  await expect(pageMenu).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: 'Home', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: 'Sign in', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(pageMenu).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: /Mushaf layout lab/i }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: /Recitation Book/i }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: /Study Library/i })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: /Mushaf interaction lab/i }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: /Quran reader/i })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Al-Fātiḥah' })).toBeVisible()
  await expect(page).toHaveURL(/\/quran\/$/)
  await expect(page.getByRole('article').first()).toBeVisible()
  await page.reload()
  await expect(page.getByRole('article').first()).toBeVisible()
  await page.getByRole('button', { name: 'Chapters' }).click()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Prototypes' })).toBeVisible()
  await page.goForward()
  await expect(
    page.getByRole('button', { name: 'Read', pressed: true }),
  ).toBeVisible()

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport)

  // Browser risk: generated styles must keep the whole reader, including verse content, accessible.
  // Open word details retain their separate modal lifecycle and accessibility check.
  const accessibility = await new AxeBuilder({ page }).analyze()
  expect(accessibility.violations).toEqual([])

  for (const destination of ['Chapters', 'Bookmarks']) {
    await page.getByRole('button', { name: destination }).click()
    await expect(
      page.getByRole('heading', { name: new RegExp(`^${destination}`) }),
    ).toBeFocused()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})
