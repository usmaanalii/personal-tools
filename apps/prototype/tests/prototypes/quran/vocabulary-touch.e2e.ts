import { expect, test } from '@playwright/test'

test.describe('touch navigation', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })

  test('opens the reading controls beside a word at the left page edge', async ({
    page,
  }) => {
    await page.goto('quran-vocabulary/?page=19')
    await expect(
      page.getByRole('region', { name: 'Mushaf page 19' }),
    ).toBeVisible()

    await page.touchscreen.tap(3, 422)

    await expect(
      page.getByRole('region', { name: 'Reading controls' }),
    ).toBeInViewport()
  })

  test('opens the reading controls from the page margin on touch', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 667, height: 375 })
    await page.goto('quran-vocabulary/?page=19')
    const mushaf = page.getByRole('region', { name: 'Mushaf page 19' })
    await expect(mushaf.getByRole('button').first()).toBeVisible()
    await page.getByRole('main').tap({ position: { x: 3, y: 190 } })

    await expect(
      page.getByRole('region', { name: 'Reading controls' }),
    ).toBeInViewport()
  })

  test('scrolls the landscape page vertically without turning it', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.goto('quran-vocabulary/?page=19')
    const reading = page.getByRole('region', { name: 'Mushaf page 19' })
    await page.getByRole('button', { name: 'Dismiss word lookup hint' }).tap()
    await expect(reading.getByRole('button').first()).toBeVisible()
    const scrollArea = page.getByRole('main')
    const before = await scrollArea.evaluate((element) => element.scrollTop)
    const touch = await page.context().newCDPSession(page)

    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 422, y: 240 }],
    })

    for (const distance of [24, 48, 72, 96, 120, 144]) {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: 422, y: 240 - distance }],
      })
    }

    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })

    await expect
      .poll(() => scrollArea.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(before)
    await expect(page).toHaveURL(/page=19/)
  })

  test('turns a page by touch and still opens a word by tapping', async ({
    page,
  }) => {
    await page.goto('quran-vocabulary/?page=1')
    const firstPage = page.getByRole('region', { name: 'Mushaf page 1' })

    await expect(firstPage).toBeVisible()

    const bounds = await firstPage.boundingBox()

    if (!bounds) throw new Error('The Mushaf page has no bounds')

    const y = bounds.y + bounds.height / 2
    const touch = await page.context().newCDPSession(page)

    await touch.send('Input.synthesizeScrollGesture', {
      x: 100,
      y,
      xDistance: 150,
      yDistance: 0,
      speed: 800,
      preventFling: true,
      gestureSourceType: 'touch',
    })

    const secondPage = page.getByRole('region', { name: 'Mushaf page 2' })
    await expect(secondPage).toBeVisible()

    await secondPage.getByRole('button').first().tap()

    await expect(
      page.getByRole('dialog', { name: 'Word meaning' }),
    ).toBeVisible()
  })
})
