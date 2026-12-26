import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('keeps the unsaved reading notice clear of the lookup hint on narrow screens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.addInitScript(() => {
    const save = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'quran-vocabulary-page')
        throw new DOMException('Storage full', 'QuotaExceededError')

      save.call(this, key, value)
    }
  })

  await page.goto('quran-vocabulary/')

  const warning = page.getByText(/Reading preferences are unavailable/)
  const hint = page.getByText(/Tap a word for its meaning/)
  await expect(warning).toBeInViewport()
  await expect(hint).toBeInViewport()

  const notice = await warning.boundingBox()
  const tip = await hint.boundingBox()
  if (!notice || !tip) throw new Error('Missing reader notice or lookup hint')

  expect(
    notice.y + notice.height <= tip.y || tip.y + tip.height <= notice.y,
  ).toBe(true)
})

test.describe('landscape reader', () => {
  test.use({ viewport: { width: 844, height: 390 } })

  test('shows a larger scrollable Mushaf page', async ({ page }) => {
    await page.goto('quran-vocabulary/?page=19')
    const mushaf = page.getByRole('region', { name: 'Mushaf page 19' })
    await expect(mushaf.getByRole('button').first()).toBeVisible()
    const bounds = await mushaf.boundingBox()

    expect(bounds?.width).toBeGreaterThan(500)
    await mushaf.getByRole('button').last().scrollIntoViewIfNeeded()
    await expect(mushaf.getByRole('button').last()).toBeInViewport()
  })

  test('reveals the page controls on keyboard focus', async ({ page }) => {
    await page.goto('quran-vocabulary/?page=19')
    await expect(
      page.getByRole('region', { name: 'Mushaf page 19' }),
    ).toBeVisible()

    const controls = page.getByRole('button', { name: 'Show controls' })
    await controls.focus()

    await expect(controls).toBeInViewport()
  })

  test('opens page controls on a wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('quran-vocabulary/?page=19')
    await expect(
      page.getByRole('region', { name: 'Mushaf page 19' }),
    ).toBeVisible()

    await page
      .getByRole('button', { name: 'Show controls', exact: true })
      .press('Enter')

    await expect(
      page.getByRole('button', { name: 'Reading settings' }),
    ).toBeVisible()
  })

  test('shows a wide opening page in the Mushaf Reader', async ({ page }) => {
    await page.goto('mushaf/')
    const mushaf = page.getByRole('region', { name: 'Mushaf page 1' })
    await expect(mushaf.getByRole('button').first()).toBeVisible()
    const bounds = await mushaf.boundingBox()

    expect(bounds?.width).toBeGreaterThan(500)
  })
})

test('preserves word positions within each page across viewport sizes', async ({
  page,
}) => {
  for (const number of [1, 2, 19, 394, 604]) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`quran-vocabulary/?page=${number}`)
    const mushaf = page.getByRole('region', { name: `Mushaf page ${number}` })
    await expect(mushaf.getByRole('button').first()).toBeVisible()
    const getPositions = () =>
      mushaf.evaluate((element) => {
        const pageBounds = element.getBoundingClientRect()

        return Array.from(element.querySelectorAll('button')).map((word) => {
          const bounds = word.getBoundingClientRect()

          return {
            text: word.textContent,
            x: (bounds.x - pageBounds.x) / pageBounds.width,
            y: (bounds.y - pageBounds.y) / pageBounds.width,
          }
        })
      })
    const portrait = await getPositions()

    for (const viewport of [
      { width: 320, height: 568 },
      { width: 844, height: 390 },
      { width: 1280, height: 720 },
    ]) {
      await page.setViewportSize(viewport)
      const resized = await getPositions()

      expect(resized).toHaveLength(portrait.length)
      for (const [index, word] of portrait.entries()) {
        expect(resized[index]?.text).toBe(word.text)
        expect(resized[index]?.x).toBeCloseTo(word.x, 3)
        expect(resized[index]?.y).toBeCloseTo(word.y, 3)
      }
    }
  }
})

test('moves focus to previous word when next reaches the end', async ({
  page,
}) => {
  await page.goto('quran-vocabulary/?page=604&view=word&word=114%3A6%3A2')
  const next = page.getByRole('button', { name: 'Next word' })
  await next.focus()

  await page.keyboard.press('Enter')

  await expect(next).toBeDisabled()
  await expect(
    page.getByRole('button', { name: 'Previous word' }),
  ).toBeFocused()
})

test('moves focus to next word when previous reaches the beginning', async ({
  page,
}) => {
  await page.goto('quran-vocabulary/?page=1')
  await page.getByRole('button', { name: 'بِسۡمِ' }).click()
  await page.getByRole('button', { name: 'Next word' }).click()
  const previous = page.getByRole('button', { name: 'Previous word' })
  await previous.focus()

  await page.keyboard.press('Enter')

  await expect(previous).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Next word' })).toBeFocused()
})

test('opens and refreshes a direct word link', async ({ page }) => {
  await page.goto('quran-vocabulary/?page=1&view=word&word=1%3A1%3A1')
  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  await expect(dialog).toContainText('In (the) name')

  await page.reload()

  await expect(dialog).toContainText('In (the) name')
})

test('returns to the same vocabulary page after visiting sign-in as a guest', async ({
  page,
}) => {
  await page.goto('quran-vocabulary/?page=19')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.getByRole('link', { name: 'Return to reader' }).click()

  await expect(
    page.getByRole('region', { name: 'Mushaf page 19' }),
  ).toBeVisible()
})

test('restores the Mushaf position after closing the controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('quran-vocabulary/?page=19')
  const mushaf = page.getByRole('region', { name: 'Mushaf page 19' })
  await expect(mushaf).toBeVisible()
  const before = await mushaf.boundingBox()

  expect(before).not.toBeNull()
  expect((before?.y ?? 0) + (before?.height ?? 0)).toBeLessThanOrEqual(700)

  await page.getByRole('button', { name: 'Show controls' }).press('Enter')

  await expect(
    page.getByRole('button', { name: 'Reading settings' }),
  ).toBeVisible()
  expect((await mushaf.boundingBox())?.width).toBe(before?.width)

  await page.getByRole('button', { name: 'Read', exact: true }).click()

  expect(await mushaf.boundingBox()).toEqual(before)
  await expect(
    page.getByRole('button', { name: 'Show controls' }),
  ).toBeFocused()
})

test('keeps the Mushaf page in place when the reader heading receives focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('quran-vocabulary/?page=19')
  const mushaf = page.getByRole('region', { name: 'Mushaf page 19' })
  await expect(mushaf).toBeVisible()
  const before = await mushaf.boundingBox()

  await page.getByRole('heading', { name: 'Quran vocabulary reader' }).focus()

  expect(await mushaf.boundingBox()).toEqual(before)
})

test('restores selected words through history across pages', async ({
  page,
}) => {
  await page.goto('quran-vocabulary/?page=1')
  const word = page.getByRole('button', { name: 'ٱلضَّآلِّينَ' })
  await word.click()
  await page.getByRole('button', { name: 'Next word' }).click()
  await expect(page.getByText('Surah 2, aayah 1')).toBeVisible()

  await page.goBack()

  await expect(page).toHaveURL(/page=1/)
  await expect(
    page.getByRole('dialog', { name: 'Word meaning' }),
  ).toContainText('ٱلضَّآلِّينَ')

  await page.goForward()

  await expect(page).toHaveURL(/page=2/)
  await expect(page.getByText('Surah 2, aayah 1')).toBeVisible()
})

test('returns focus to the selected word on Escape from Word details', async ({
  page,
}) => {
  await page.goto('quran-vocabulary/?page=1')
  const word = page.getByRole('button', { name: 'بِسۡمِ' })
  await word.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  const next = dialog.getByRole('button', { name: 'Next word' })
  const accessibility = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .analyze()

  expect(accessibility.violations).toEqual([])

  await next.focus()
  await page.keyboard.press('Escape')

  await expect(dialog).toBeHidden()
  await expect(word).toBeFocused()
})

test('shows an edge panel with controls inside the landscape safe area', async ({
  page,
}) => {
  const viewport = { width: 844, height: 390 }
  const insets = { top: 24, left: 48, right: 32, bottom: 24 }
  await page.setViewportSize(viewport)
  const device = await page.context().newCDPSession(page)
  await device.send('Emulation.setSafeAreaInsetsOverride', { insets })

  await page.goto('quran-vocabulary/?page=1&view=word&word=1%3A1%3A2')

  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  await expect(dialog).toBeVisible()
  const panel = await dialog.boundingBox()

  if (!panel) throw new Error('Word details did not open')

  expect.soft(panel.x).toBeGreaterThan(viewport.width / 2)
  expect
    .soft(panel.x + panel.width)
    .toBeLessThanOrEqual(viewport.width - insets.right)

  for (const name of ['Close word details', 'Previous word', 'Next word']) {
    const control = dialog.getByRole('button', { name, exact: true })
    await control.scrollIntoViewIfNeeded()
    await expect(control).toBeInViewport({ ratio: 1 })
    const bounds = await control.evaluate((element) => {
      const { top, left, right, bottom } = element.getBoundingClientRect()

      return { top, left, right, bottom }
    })

    expect.soft(bounds.top, name).toBeGreaterThanOrEqual(insets.top)
    expect.soft(bounds.left, name).toBeGreaterThanOrEqual(insets.left)
    expect
      .soft(bounds.right, name)
      .toBeLessThanOrEqual(viewport.width - insets.right)
    expect
      .soft(bounds.bottom, name)
      .toBeLessThanOrEqual(viewport.height - insets.bottom)
  }
})

test('keeps word navigation reachable with a long meaning in landscape', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 240 })
  await page.goto('quran-vocabulary/?page=19')
  await page.getByRole('button', { name: 'وَٱلۡعَٰكِفِينَ' }).click()
  await expect(
    page.getByText('and those who seclude themselves for devotion and prayer'),
  ).toBeVisible()

  const next = page.getByRole('button', { name: 'Next word' })
  await next.scrollIntoViewIfNeeded()
  await expect(next).toBeInViewport({ ratio: 1 })
})

test('shows the long meaning above word navigation in landscape', async ({
  page,
}) => {
  await page.setViewportSize({ width: 750, height: 342 })
  await page.goto('quran-vocabulary/?page=19')
  await page.getByRole('button', { name: 'وَٱلۡعَٰكِفِينَ' }).click()
  const meaning = page.getByText(
    'and those who seclude themselves for devotion and prayer',
  )
  await expect(meaning).toBeVisible()
  const meaningBounds = await meaning.boundingBox()
  const navigationBounds = await page
    .getByRole('navigation', { name: 'Word navigation' })
    .boundingBox()

  expect(meaningBounds).not.toBeNull()
  expect(navigationBounds).not.toBeNull()
  expect(
    (meaningBounds?.y ?? 0) + (meaningBounds?.height ?? 0),
  ).toBeLessThanOrEqual(navigationBounds?.y ?? 0)
})

test('gives the selected Arabic word more space than the reference', async ({
  page,
}) => {
  await page.goto('quran-vocabulary/?page=1')
  await page.getByRole('button', { name: 'بِسۡمِ' }).click()

  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  const word = await dialog.locator('[lang="ar"]').boundingBox()
  const reference = await dialog.getByText('Surah 1, aayah 1').boundingBox()

  expect(word?.height).toBeGreaterThan((reference?.height ?? 0) * 2)
})

test('keeps a long word meaning in a bottom panel that leaves half the portrait viewport visible', async ({
  page,
}) => {
  const viewport = { width: 390, height: 844 }
  await page.setViewportSize(viewport)
  await page.goto('quran-vocabulary/?page=19')

  await page.getByRole('button', { name: 'وَٱلۡعَٰكِفِينَ' }).click()

  const details = page.getByRole('dialog', { name: 'Word meaning' })
  await expect(
    details.getByText(
      'and those who seclude themselves for devotion and prayer',
      { exact: true },
    ),
  ).toBeInViewport()
  const bounds = await details.boundingBox()

  if (!bounds) throw new Error('Word details did not open')

  expect(bounds.height).toBeLessThanOrEqual(viewport.height / 2)
  expect(bounds.y + bounds.height).toBe(viewport.height)
  expect(bounds.width).toBe(viewport.width)
})

test('restores focus to the next page word after closing details', async ({
  page,
}) => {
  await page.goto('quran-vocabulary/?page=1')
  const firstPage = page.getByRole('region', { name: 'Mushaf page 1' })
  await firstPage.getByRole('button').last().click()

  await page.getByRole('button', { name: 'Next word' }).click()
  await expect(page).toHaveURL(/page=2/)
  await page.getByRole('button', { name: 'Close word details' }).click()

  const secondPage = page.getByRole('region', { name: 'Mushaf page 2' })
  await expect(secondPage.getByRole('button').first()).toBeFocused()
})

test('highlights only the current word as lookup moves through the Mushaf', async ({
  page,
}) => {
  await page.goto('quran-vocabulary/?page=1')
  const first = page.locator('button').filter({ hasText: /^بِسۡمِ$/ })
  const second = page.locator('button').filter({ hasText: /^ٱللَّهِ$/ })
  await first.click()

  await page.getByRole('button', { name: 'Next word' }).click()

  await expect(second).toHaveAttribute('aria-pressed', 'true', {
    timeout: 3000,
  })
  await expect(first).toHaveAttribute('aria-pressed', 'false')
})

test('opens and refreshes the vocabulary reader directly', async ({ page }) => {
  await page.goto('quran-vocabulary/?page=1')

  await expect(
    page.getByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()

  await page.reload()

  await expect(
    page.getByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'بِسۡمِ' }).click()

  await expect(page.getByText('In (the) name', { exact: true })).toBeVisible()
})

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
