import { expect, test } from '@playwright/test'
import { mockQuranContent } from './content-fixture'

test.describe('touch navigation', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })

  test('opens word navigation on a single tap of a printed number and returns to the marker', async ({
    page,
  }) => {
    await mockQuranContent(page)
    await page.goto('quran-vocabulary-tracker/?page=1')
    const marker = page.getByRole('button', { name: 'Aayah 1:1', exact: true })

    await marker.tap()

    const dialog = page.getByRole('dialog', { name: 'Aayah 1:1' })
    await expect(
      dialog.getByRole('button', { name: 'Next word' }),
    ).toBeInViewport()

    await dialog.getByRole('button', { name: 'Close aayah details' }).tap()

    await expect(marker).toBeFocused()
  })

  test('opens the enlarged aayah number after a pinch and restores focus on close', async ({
    page,
  }) => {
    await mockQuranContent(page)
    await page.goto('quran-vocabulary-tracker/?page=1')
    await page.getByRole('button', { name: 'Show controls' }).press('Enter')
    await page.getByRole('button', { name: 'Page menu' }).tap()
    await page.getByRole('button', { name: /Reading settings/ }).tap()
    await page.getByRole('button', { name: 'Adaptive', exact: true }).tap()
    await page.getByRole('button', { name: 'Back to reading' }).tap()

    const marker = page.getByRole('button', { name: 'Aayah 1:1', exact: true })
    const bounds = await marker.boundingBox()

    if (!bounds) throw new Error('Missing first aayah number')

    const x = bounds.x + bounds.width / 2
    const y = bounds.y + bounds.height / 2
    const height = () =>
      marker.evaluate((element) => element.getBoundingClientRect().height)
    const touch = await page.context().newCDPSession(page)

    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x, y },
        { x: x + 65, y },
      ],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x, y },
        { x: x + 100, y },
      ],
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })

    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(height).toBeGreaterThan(bounds.height)
    await marker.tap()

    const dialog = page.getByRole('dialog', { name: 'Aayah 1:1' })
    await dialog.getByRole('button', { name: 'Next word' }).tap()
    await expect(dialog.getByRole('status')).toContainText('of Allah')

    await dialog.getByRole('button', { name: 'Close aayah details' }).tap()

    await expect(marker).toBeFocused()
    await expect.poll(height).toBeGreaterThan(bounds.height)
  })

  for (const number of [3, 19]) {
    test(`opens the reading controls from the left margin of page ${number}`, async ({
      page,
    }) => {
      await page.goto(`quran-vocabulary-tracker/?page=${number}`)
      await expect(
        page.getByRole('region', { name: `Page ${number}` }),
      ).toBeVisible()

      await page.touchscreen.tap(3, 422)

      await expect(
        page.getByRole('region', { name: 'Reading controls' }),
      ).toBeInViewport()
    })
  }

  test('opens the reading controls from the page margin on touch', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 667, height: 375 })
    await page.goto('quran-vocabulary-tracker/?page=19')
    const mushaf = page.getByRole('region', { name: 'Page 19' })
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
    await page.goto('quran-vocabulary-tracker/?page=19')
    const reading = page.getByRole('region', { name: 'Page 19' })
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
    await page.goto('quran-vocabulary-tracker/?page=1')
    const firstPage = page.getByRole('region', { name: 'Page 1' })

    await expect(firstPage).toBeVisible()

    const bounds = await firstPage.boundingBox()

    if (!bounds) throw new Error('The Page has no bounds')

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

    const secondPage = page.getByRole('region', { name: 'Page 2' })
    await expect(secondPage).toBeVisible()

    await secondPage.getByRole('button').first().tap()

    await expect(
      page.getByRole('dialog', { name: 'Word meaning' }),
    ).toBeVisible()
  })
})
