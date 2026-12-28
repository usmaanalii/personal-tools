import { expect, test } from '@playwright/test'
import { expectNextOnLeft } from '../reading-navigation'

for (const reader of [
  'mushaf-reader',
  'quran-com-content-explorer',
  'qul-resource-browser',
  'quran-vocabulary-tracker',
]) {
  test(`${reader} turns to the next page with ArrowLeft and back with ArrowRight`, async ({
    page,
  }) => {
    await page.goto(`./${reader}/?page=19`)
    const start = page.getByRole('region', { name: 'Page 19' })

    await expect(start).toBeVisible()

    await page.keyboard.press('ArrowLeft')

    await expect(page.getByRole('region', { name: 'Page 20' })).toBeVisible()

    await page.keyboard.press('ArrowRight')

    await expect(start).toBeVisible()
  })

  test(`${reader} moves the caret with both arrows while editing the page number`, async ({
    page,
  }) => {
    await page.goto(`./${reader}/?page=19`)

    if (reader === 'mushaf-reader') {
      await page
        .getByRole('button', { name: 'Show page controls' })
        .press('Enter')
    }

    if (reader === 'quran-vocabulary-tracker') {
      await page.getByRole('button', { name: 'Show controls' }).press('Enter')
      await page.getByRole('button', { name: 'Page 19 / 604' }).press('Enter')
    }

    if (reader === 'qul-resource-browser') {
      await page
        .getByRole('button', { name: 'Go to', exact: true })
        .press('Enter')
    }

    const field = page.getByRole('spinbutton', { name: 'Page number' })
    await field.press('End')

    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('2')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Backspace')

    await expect(field).toHaveValue('12')
    await expect(page).toHaveURL(/[?&]page=19(&|$)/)
  })

  test(`${reader} shows Next page to the left of Previous page`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`./${reader}/?page=19`)

    if (reader === 'quran-vocabulary-tracker') {
      await page
        .getByRole('button', { name: 'Dismiss word lookup hint' })
        .click()
      await page.getByRole('button', { name: 'Show controls' }).press('Enter')
    }

    if (reader === 'mushaf-reader') {
      await page
        .getByRole('button', { name: 'Show page controls' })
        .press('Enter')
    }

    const next = page.getByRole('button', { name: 'Next page' })
    const previous = page.getByRole('button', { name: 'Previous page' })

    await expect(next).toBeInViewport()
    await expect(previous).toBeInViewport()
    await expectNextOnLeft(next, previous)
  })
}

test.describe('touch navigation', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })

  test('hides controls on swipe and opens word details after swiping back and tapping', async ({
    page,
  }) => {
    const touch = await page.context().newCDPSession(page)
    async function swipe(from: number, to: number, y: number) {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: from, y }],
      })
      for (let step = 1; step <= 5; step++) {
        await page.waitForTimeout(40)
        await touch.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: from + ((to - from) * step) / 5, y }],
        })
      }
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
    }

    await page.goto('./mushaf-reader/?page=394')
    const firstPage = page.getByRole('region', { name: 'Page 394' })
    const firstWord = firstPage.getByRole('button').first()
    await expect(firstWord).toBeVisible()
    await page.getByText('Show page controls', { exact: true }).tap()
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
    const bounds = await firstPage.getByRole('button').last().boundingBox()
    if (!bounds) throw new Error('The last word has no bounds')
    await swipe(50, 300, bounds.y + bounds.height / 2)
    await expect(page.getByRole('region', { name: 'Page 395' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
    await expect(
      page.getByRole('region', { name: 'Selected word' }),
    ).toHaveCount(0)

    await swipe(300, 50, 400)
    await expect(firstWord).toBeVisible()
    await firstWord.tap()
    await expect(
      page.getByRole('region', { name: 'Selected word' }),
    ).toBeVisible()

    await page.goto('./mushaf-reader/?page=604')
    await expect(page.getByRole('region', { name: 'Page 604' })).toBeVisible()
    await page.getByText('Show page controls', { exact: true }).tap()
    await swipe(50, 300, 650)
    await expect(page.getByRole('region', { name: 'Page 604' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
    await expect(
      page.getByRole('region', { name: 'Selected word' }),
    ).toHaveCount(0)
  })
})

test('keeps the revealed toolbar inside the device safe area without moving the Mushaf', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const device = await page.context().newCDPSession(page)
  const insets = { top: 48, left: 32, right: 32, bottom: 24 }
  await device.send('Emulation.setSafeAreaInsetsOverride', { insets })
  await page.goto('./mushaf-reader/?page=19')
  const reading = page.getByRole('region', { name: 'Page 19' })
  await expect(reading.getByRole('button').first()).toBeVisible()
  const before = await reading.boundingBox()

  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  const home = await page.getByRole('link', { name: 'Home' }).boundingBox()
  const signIn = await page.getByRole('link', { name: 'Sign in' }).boundingBox()

  expect(home?.y).toBeGreaterThanOrEqual(insets.top)
  expect(home?.x).toBeGreaterThanOrEqual(insets.left)
  expect((signIn?.x ?? 390) + (signIn?.width ?? 0)).toBeLessThanOrEqual(
    390 - insets.right,
  )
  expect(await reading.boundingBox()).toEqual(before)

  await page.setViewportSize({ width: 390, height: 620 })

  await expect
    .poll(async () => {
      const bounds = await reading.boundingBox()
      return bounds ? bounds.y + bounds.height : Infinity
    })
    .toBeLessThanOrEqual(621)
})

test('shows 16px text in a 44px page field on narrow screens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('./mushaf-reader/?page=19')
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')

  const field = page.getByRole('spinbutton', { name: 'Page number' })

  expect.soft((await field.boundingBox())?.height).toBe(44)
  expect
    .soft(await field.evaluate((input) => getComputedStyle(input).fontSize))
    .toBe('16px')
})

test('keeps page arrows on one row and account and page targets at least 44 by 44 pixels at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('./mushaf-reader/?page=19')
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')

  const previous = page.getByRole('button', { name: 'Previous page' })
  const next = page.getByRole('button', { name: 'Next page' })

  expect((await previous.boundingBox())?.y).toBe((await next.boundingBox())?.y)

  for (const control of [
    page.getByRole('button', { name: 'Go', exact: true }),
    page.getByRole('link', { name: 'Home', exact: true }),
    page.getByRole('link', { name: 'Sign in', exact: true }),
    page.getByRole('spinbutton', { name: 'Page number' }),
    previous,
    next,
    page.getByRole('button', { name: 'Close page controls' }),
  ]) {
    const bounds = await control.boundingBox()
    expect.soft(bounds?.width, `${control} width`).toBeGreaterThanOrEqual(44)
    expect.soft(bounds?.height, `${control} height`).toBeGreaterThanOrEqual(44)
  }
})

test.describe('landscape Mushaf', () => {
  test.use({ viewport: { width: 844, height: 390 } })

  test('shows the controls hint before scrolling', async ({ page }) => {
    await page.goto('./mushaf-reader/?page=19')
    await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()

    await expect(
      page.getByText('Show page controls', { exact: true }),
    ).toBeInViewport()
  })

  test('opens controls from the hint on a wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('./mushaf-reader/?page=19')
    await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()

    await page
      .getByText('Show page controls', { exact: true })
      .click({ timeout: 2000 })

    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  })

  test('brings the last word into view on a page wider than 500px', async ({
    page,
  }) => {
    await page.goto('./mushaf-reader/?page=19')
    const reading = page.getByRole('region', { name: 'Page 19' })
    await expect(reading.getByRole('button').first()).toBeVisible()
    const bounds = await reading.boundingBox()

    expect(bounds?.width).toBeGreaterThan(500)
    expect(bounds?.y).toBeGreaterThanOrEqual(0)
    await reading.getByRole('button').last().scrollIntoViewIfNeeded()
    await expect(reading.getByRole('button').last()).toBeInViewport()
  })
})

test('keeps the whole reading page stationary in portrait', async ({
  page,
}) => {
  for (const viewport of [{ width: 390, height: 700 }]) {
    await page.setViewportSize(viewport)
    for (const number of [1, 2, 9, 394, 604]) {
      await page.goto(`./mushaf-reader/?page=${number}`)
      const reading = page.getByRole('region', {
        name: `Page ${number}`,
      })
      await expect(reading.getByRole('button').first()).toBeVisible()
      const before = await reading.boundingBox()
      await page.evaluate(() => window.scrollTo(0, 500))
      const after = await reading.boundingBox()

      expect(before).not.toBeNull()
      expect(after?.y).toBe(before?.y)
      expect(after?.y).toBeGreaterThanOrEqual(0)
      expect((after?.y ?? 0) + (after?.height ?? 0)).toBeLessThanOrEqual(
        viewport.height + 1,
      )
      if (number === 9 && viewport.width < viewport.height) {
        expect(after?.width).toBeGreaterThan(viewport.width * 0.95)
      }
      if (number === 1 || number === 394) {
        await page
          .getByRole('button', { name: 'Show page controls' })
          .press('Enter')
        expect(await reading.boundingBox()).toEqual(before)
        await page.getByRole('button', { name: 'Close page controls' }).click()
        expect(await reading.boundingBox()).toEqual(before)
      }
    }
    await page
      .getByRole('button', { name: 'Show page controls' })
      .press('Enter')
    const number = page.getByRole('spinbutton', { name: 'Page number' })
    await number.fill('394')
    await number.press('Enter')
    await page.getByRole('button', { name: 'Close page controls' }).click()
    await page
      .getByRole('region', { name: 'Page 394' })
      .getByRole('button')
      .first()
      .click()
    await expect(
      page.getByRole('region', { name: 'Selected word' }),
    ).toBeVisible()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  }
})

test('returns focus after closing word details and keeps page 303 open on reload', async ({
  page,
}) => {
  await page.goto('./')
  await page.getByRole('link', { name: /Mushaf Reader/ }).click()
  await expect(page).toHaveURL(/\/personal-tools\/mushaf-reader\/$/)

  const opening = page.getByRole('region', {
    name: 'Page 1',
    exact: true,
  })
  const word = opening.getByRole('button', { name: 'بِسۡمِ', exact: true })
  await word.press('Enter')
  const details = page.getByRole('region', { name: 'Selected word' })
  await expect(details.getByText('1:1:1', { exact: true })).toBeVisible()
  await details
    .getByRole('button', { name: 'Close word details' })
    .press('Escape')
  await expect(word).toBeFocused()

  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  const number = page.getByRole('spinbutton', { name: 'Page number' })
  await number.fill('302')
  await number.press('Enter')
  const dense = page.getByRole('region', {
    name: 'Page 302',
    exact: true,
  })
  await expect(dense.getByRole('button').first()).toBeVisible()

  await page.getByRole('button', { name: 'Next page' }).click()
  const next = page.getByRole('region', {
    name: 'Page 303',
    exact: true,
  })
  await expect(next.getByRole('button').first()).toBeVisible()
  await page.reload()

  await expect(next.getByRole('button').first()).toBeVisible()
  await expect(details).toHaveCount(0)
})
