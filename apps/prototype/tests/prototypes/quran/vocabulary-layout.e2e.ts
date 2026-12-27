import { expect, test } from '@playwright/test'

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

  await page.goto('quran-vocabulary-tracker/')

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

  test('brings the last word into view on a page wider than 500px', async ({
    page,
  }) => {
    await page.goto('quran-vocabulary-tracker/?page=19')
    const mushaf = page.getByRole('region', { name: 'Page 19' })
    await expect(mushaf.getByRole('button').first()).toBeVisible()
    const bounds = await mushaf.boundingBox()

    expect(bounds?.width).toBeGreaterThan(500)
    await mushaf.getByRole('button').last().scrollIntoViewIfNeeded()
    await expect(mushaf.getByRole('button').last()).toBeInViewport()
  })

  test('reveals the page controls on keyboard focus', async ({ page }) => {
    await page.goto('quran-vocabulary-tracker/?page=19')
    await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()

    const controls = page.getByRole('button', { name: 'Show controls' })
    await controls.focus()

    await expect(controls).toBeInViewport()
  })

  test('opens page controls on a wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('quran-vocabulary-tracker/?page=19')
    await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()

    await page
      .getByRole('button', { name: 'Show controls', exact: true })
      .press('Enter')

    await expect(
      page.getByRole('button', { name: 'Reading settings' }),
    ).toBeVisible()
  })

  test('shows the opening page at more than 500px wide', async ({ page }) => {
    await page.goto('mushaf-reader/')
    const mushaf = page.getByRole('region', { name: 'Page 1' })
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
    await page.goto(`quran-vocabulary-tracker/?page=${number}`)
    const mushaf = page.getByRole('region', { name: `Page ${number}` })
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

test('shows an edge panel with controls inside the landscape safe area', async ({
  page,
}) => {
  const viewport = { width: 844, height: 390 }
  const insets = { top: 24, left: 48, right: 32, bottom: 24 }
  await page.setViewportSize(viewport)
  const device = await page.context().newCDPSession(page)
  await device.send('Emulation.setSafeAreaInsetsOverride', { insets })

  await page.goto('quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A2')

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

test('scrolls Next word into view for a long meaning in landscape', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 240 })
  await page.goto('quran-vocabulary-tracker/?page=19')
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
  await page.goto('quran-vocabulary-tracker/?page=19')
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
  await page.goto('quran-vocabulary-tracker/?page=1')
  await page.getByRole('button', { name: 'بِسۡمِ' }).click()

  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  const word = await dialog.locator('[lang="ar"]').boundingBox()
  const reference = await dialog.getByText('Surah 1, aayah 1').boundingBox()

  expect(word?.height).toBeGreaterThan((reference?.height ?? 0) * 2)
})

test('limits the word panel to the bottom half of the portrait screen', async ({
  page,
}) => {
  const viewport = { width: 390, height: 844 }
  await page.setViewportSize(viewport)
  await page.goto('quran-vocabulary-tracker/?page=19')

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
