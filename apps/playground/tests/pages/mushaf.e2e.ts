import { expect, test } from '@playwright/test'

test.describe('touch navigation', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })

  test('turns pages with swipes and still opens word details on tap', async ({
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

    await page.goto('./mushaf/?page=394')
    const firstPage = page.getByRole('region', { name: 'Mushaf page 394' })
    const firstWord = firstPage.getByRole('button').first()
    await expect(firstWord).toBeVisible()
    const bounds = await firstWord.boundingBox()
    if (!bounds) throw new Error('The first word has no bounds')
    await swipe(bounds.x + bounds.width / 2, 50, bounds.y + bounds.height / 2)
    await expect(
      page.getByRole('region', { name: 'Mushaf page 395' }),
    ).toBeVisible()
    await expect(
      page.getByRole('region', { name: 'Selected word' }),
    ).toHaveCount(0)

    await swipe(50, 300, 400)
    await expect(firstWord).toBeVisible()
    await firstWord.tap()
    await expect(
      page.getByRole('region', { name: 'Selected word' }),
    ).toBeVisible()

    await page.goto('./mushaf/?page=604')
    await expect(
      page.getByRole('region', { name: 'Mushaf page 604' }),
    ).toBeVisible()
    await swipe(300, 50, 400)
    await expect(
      page.getByRole('region', { name: 'Mushaf page 604' }),
    ).toBeVisible()
    await expect(
      page.getByRole('region', { name: 'Selected word' }),
    ).toHaveCount(0)
  })
})

test('keeps the whole reading page stationary within the viewport', async ({
  page,
}) => {
  for (const viewport of [
    { width: 390, height: 700 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport)
    for (const number of [1, 2, 9, 394, 604]) {
      await page.goto(`./mushaf/?page=${number}`)
      const reading = page.getByRole('region', {
        name: `Mushaf page ${number}`,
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
    }
    await page
      .getByRole('button', { name: 'Show page controls' })
      .press('Enter')
    const number = page.getByRole('spinbutton', { name: 'Page number' })
    await number.fill('394')
    await number.press('Enter')
    await page.getByRole('button', { name: 'Close page controls' }).click()
    await page
      .getByRole('region', { name: 'Mushaf page 394' })
      .getByRole('button')
      .first()
      .click()
    await expect(
      page.getByRole('region', { name: 'Selected word' }),
    ).toBeVisible()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  }
})

test('opens a real Mushaf page, selects a word, and refreshes the next page', async ({
  page,
}) => {
  await page.goto('./')
  await page.getByRole('link', { name: /Mushaf layout lab/ }).click()
  await expect(page).toHaveURL(/\/personal-tools\/mushaf\/$/)

  const opening = page.getByRole('region', {
    name: 'Mushaf page 1',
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
    name: 'Mushaf page 302',
    exact: true,
  })
  await expect(dense.getByRole('button').first()).toBeVisible()

  await page.getByRole('button', { name: 'Next page' }).click()
  const next = page.getByRole('region', {
    name: 'Mushaf page 303',
    exact: true,
  })
  await expect(next.getByRole('button').first()).toBeVisible()
  await page.reload()

  await expect(next.getByRole('button').first()).toBeVisible()
  await expect(details).toHaveCount(0)
})
