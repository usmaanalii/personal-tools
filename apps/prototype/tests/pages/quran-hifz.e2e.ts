import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('reloads the calendar with blocked fonts and returns keyboard focus to the overdue cell', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 })
  const slabRequests: string[] = []
  await page.route('**/*.ttf', (route) => {
    slabRequests.push(route.request().url())
    return route.abort()
  })

  await page.goto('./quran-hifz/')
  await page.reload()

  const cell = page.getByRole('button', {
    name: 'Page 291, 23 December: Overdue',
  })
  await expect(cell).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await expect
    .poll(() => slabRequests.some((url) => url.includes('RobotoSlab')))
    .toBe(true)
  await cell.press('Enter')
  await expect(
    page.getByRole('heading', { name: 'Review marks' }),
  ).toBeFocused()
  await page.getByRole('button', { name: 'Back to Today' }).press('Enter')
  await expect(cell).toBeFocused()
})

test('keeps page labels visible while panning stage columns in zoomed landscape', async ({
  page,
}) => {
  await page.setViewportSize({ width: 667, height: 375 })
  await page.goto('./quran-hifz/')
  await page.getByRole('button', { name: 'Progression' }).press('Enter')
  // Double the CSS scale to exercise reflow and the nested scroll region.
  await page.evaluate(() => {
    document.documentElement.style.zoom = '2'
  })
  const scroller = page.getByRole('region', { name: 'Stage columns' })
  const rowLabel = scroller.getByRole('button', {
    name: 'Page 291',
    pressed: true,
  })
  await expect(
    scroller.getByRole('columnheader', { name: '1–9' }),
  ).toBeAttached()
  const before = await rowLabel.boundingBox()

  await scroller.evaluate((element) => {
    element.scrollLeft = element.scrollWidth
  })

  expect(
    await scroller.evaluate((element) => element.scrollLeft),
  ).toBeGreaterThan(0)
  expect((await rowLabel.boundingBox())?.x).toBeCloseTo(before?.x ?? -1, 0)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0)
})

test('renders the six fixture journeys and save states independently of the account shell', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const stories = [
    ['today', 'Today'],
    ['progression', 'Progression'],
    ['new-page', 'New page'],
    ['review-marks', 'Review marks'],
    ['practice', 'Practice'],
    ['mistake-history', 'Mistake history'],
  ] as const

  for (const [id, title] of stories) {
    await page.goto(
      `./storybook/iframe.html?id=recitation-book--${id}&viewMode=story`,
    )
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
    expect(
      (await new AxeBuilder({ page }).include('main').analyze()).violations,
    ).toEqual([])
  }

  await page.goto(
    './storybook/iframe.html?id=recitation-book--saving&viewMode=story',
  )
  await expect(page.getByRole('status')).toHaveText('Saving review…')
  await page.goto(
    './storybook/iframe.html?id=recitation-book--failed-save&viewMode=story',
  )
  await expect(page.getByRole('alert')).toContainText('Could not save')
  await page.getByRole('button', { name: 'Retry save' }).press('Enter')
  await expect(page.getByRole('status')).toHaveText('Recitation recorded.')
  await page.goto(
    './storybook/iframe.html?id=recitation-book--completed&viewMode=story',
  )
  await expect(page.getByRole('status')).toHaveText('Recitation recorded.')
})
