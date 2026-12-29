import { expect, test } from '@playwright/test'
import { expectNextOnLeft } from '../reading-navigation'

test('a large trackpad pinch stops at the Adaptive zoom limits', async ({
  page,
}) => {
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()

  const pane = page.getByRole('region', { name: 'Adaptive' })
  const change = (scale: number) =>
    pane.evaluate((element, scale) => {
      element.dispatchEvent(
        Object.assign(new Event('gesturechange'), { scale }),
      )
    }, scale)

  await pane.dispatchEvent('gesturestart')
  await change(3)

  await expect(page.getByText('200%', { exact: true })).toBeVisible()

  await change(0.4)
  await pane.dispatchEvent('gestureend')

  await expect(page.getByText('75%', { exact: true })).toBeVisible()
})

test('the missing word cover tracks each line size during a pinch', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
  const pane = page.getByRole('region', { name: 'Adaptive' })
  await pane.getByRole('button', { name: 'سَوَآءٌ', exact: true }).click()
  await page.getByRole('button', { name: 'Hide word' }).click()
  const cue = pane.getByText('Missing word')
  const device = await page.context().newCDPSession(page)
  await device.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  const measure = () =>
    cue.evaluate((element) => {
      const cover = element.previousElementSibling?.getBoundingClientRect()
      const line = element.parentElement?.parentElement
        ?.querySelector('dk-text')
        ?.shadowRoot?.querySelector('canvas')
        ?.getBoundingClientRect()

      if (!cover || !line) throw new Error('Missing cover or line')

      return { ratio: cover.height / line.height, width: cover.width }
    })

  const before = await measure()

  for (let step = 0; step <= 10; step++) {
    await device.send('Input.dispatchTouchEvent', {
      type: step ? 'touchMove' : 'touchStart',
      touchPoints: [
        { x: 145 - step * 5, y: 400 },
        { x: 245 + step * 5, y: 400 },
      ],
    })

    expect((await measure()).ratio).toBeCloseTo(before.ratio, 1)
  }

  await device.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })

  await expect
    .poll(async () => (await measure()).width)
    .toBeGreaterThan(before.width * 1.7)
})

test('concealing a word removes its ink and name without moving its neighbours in Compare', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Compare' }).click()
  const pane = page.getByRole('region', { name: 'Adaptive' })
  const word = pane.getByRole('button', { name: 'سَوَآءٌ', exact: true })
  const neighbour = pane
    .getByRole('button', { name: 'كَفَرُواْ', exact: true })
    .first()
  const line = pane.locator('canvas').first()
  await word.click()
  const before = await neighbour.boundingBox()
  const bitmap = () =>
    line.evaluate((canvas) => {
      if (!(canvas instanceof HTMLCanvasElement))
        throw new Error('Missing line')

      const context = canvas.getContext('2d')

      if (!context) throw new Error('Missing line context')

      // At 390px the fourth word occupies columns 215–248 of the first bitmap.
      const pixels = context.getImageData(215, 0, 34, canvas.height).data
      const ink = pixels.some(
        (channel, index) => index % 4 === 3 && channel > 0,
      )

      return { ink, line: canvas.toDataURL() }
    })

  const original = await bitmap()
  expect(original.ink).toBe(true)

  await page.getByRole('button', { name: 'Hide word' }).click()

  await expect(
    page.getByRole('button', { name: 'سَوَآءٌ', exact: true }),
  ).toHaveCount(0)
  await expect(pane.getByText('Missing word')).toHaveCount(1)
  expect(await pane.ariaSnapshot()).not.toContain('سَوَآءٌ')
  await expect.poll(async () => (await bitmap()).ink).toBe(false)
  expect(await neighbour.boundingBox()).toEqual(before)

  await page.getByRole('button', { name: 'Reveal (1)' }).click()

  await expect(word).toBeVisible()
  await expect
    .poll(async () => (await bitmap()).line === original.line)
    .toBe(true)
})

for (const { name, x, y, reference, neighbour } of [
  { name: 'لَهُمۡ', x: 199.515625, y: 32.5, reference: '2:11:3', neighbour: 'لَا' },
  {
    name: 'ٱلَّذِينَ',
    x: 314.515625,
    y: 27.5,
    reference: '2:6:2',
    neighbour: 'كَفَرُواْ',
  },
]) {
  test(`tapping the tail of ${name} selects ${reference} and keeps ${neighbour} unselected`, async ({
    browser,
  }) => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })

    try {
      await page.goto('./digitalkhatt/?page=3')
      await page.getByRole('button', { name: 'Adaptive', exact: true }).tap()
      const pane = page.getByRole('region', { name: 'Adaptive' })
      const word = pane.getByRole('button', { name, exact: true }).first()
      const top = await word.evaluate((element) => {
        element.scrollIntoView({ block: 'center' })

        return element.getBoundingClientRect().top
      })

      await page.touchscreen.tap(x, top + y)

      await expect(page.getByText(reference)).toBeVisible()
      await expect(
        pane.getByRole('button', { name: neighbour, exact: true }).first(),
      ).toHaveAttribute('aria-pressed', 'false')
    } finally {
      await page.close()
    }
  })
}

test('touches at the same x select حَاسِدٍ above and the tail of شَرِّ below at 130%', async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })

  try {
    await page.goto('./digitalkhatt/?page=604')
    await page.getByRole('button', { name: 'Adaptive', exact: true }).tap()
    const zoom = page.getByRole('button', { name: 'Zoom in' })

    for (let step = 0; step < 3; step++) await zoom.tap()

    const pane = page.getByRole('region', { name: 'Adaptive' })
    const word = pane.getByRole('button', { name: 'حَاسِدٍ', exact: true })
    await expect
      .poll(() => word.evaluate((element) => element.clientHeight))
      .toBe(57)
    const top = await word.evaluate((element) => {
      element.scrollIntoView({ block: 'center' })

      return element.getBoundingClientRect().top
    })

    await page.touchscreen.tap(71.53125, top + 33.5)

    await expect(page.getByText('113:5:3')).toBeVisible()

    await page.touchscreen.tap(71.53125, top + 47.5)

    await expect(page.getByText('113:5:2')).toBeVisible()
    await expect(word).toHaveAttribute('aria-pressed', 'false')
  } finally {
    await page.close()
  }
})

test('touches near the stretched ends of the first three words select their own references at 150%', async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })

  try {
    await page.goto('./digitalkhatt/?page=3')
    await page.getByRole('button', { name: 'Adaptive', exact: true }).tap()
    const zoom = page.getByRole('button', { name: 'Zoom in' })

    for (let step = 0; step < 5; step++) await zoom.tap()

    const pane = page.getByRole('region', { name: 'Adaptive' })
    await expect
      .poll(() =>
        pane
          .locator('canvas')
          .first()
          .evaluate((canvas) => canvas.clientHeight),
      )
      .toBeGreaterThanOrEqual(65)
    const y = await pane
      .locator('canvas')
      .first()
      .evaluate((canvas) => {
        const box = canvas.getBoundingClientRect()

        return box.top + box.height / 2
      })

    // Points on the visible letters, independent of the button geometry.
    for (const [x, reference] of [
      [310, '2:6:1'],
      [210, '2:6:2'],
      [90, '2:6:3'],
    ] as const) {
      await page.touchscreen.tap(x, y)

      await expect(page.getByText(reference)).toBeVisible()
    }
  } finally {
    await page.close()
  }
})

test('selecting the second word leaves the overlapping edge of the third word unchanged', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
  const pane = page.getByRole('region', { name: 'Adaptive' })
  const second = pane
    .getByRole('button', { name: 'ٱلَّذِينَ', exact: true })
    .first()
  await expect(second).toBeVisible()
  const y = await pane
    .locator('canvas')
    .first()
    .evaluate((canvas) => {
      const box = canvas.getBoundingClientRect()

      return Math.round(box.top + box.height / 2) - 10
    })

  // The third word's mark reaches x=314 at this viewport and font size.
  const clip = { x: 310, y, width: 5, height: 20 }
  const before = await page.screenshot({ clip })

  await second.click()
  await page.mouse.move(0, 0)

  await expect(second).toHaveAttribute('aria-pressed', 'true')
  expect(await page.screenshot({ clip })).toEqual(before)
})

for (const width of [290, 320, 390]) {
  test(`switching between short and long references keeps the next word stationary at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('./digitalkhatt/?page=22')
    await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
    await page.getByRole('slider').press('Home')
    const pane = page.getByRole('region', { name: 'Adaptive' })
    const next = pane.getByRole('button', { name: 'نَرَىٰ', exact: true })
    await pane.getByRole('button', { name: 'رَّحِيمٞ', exact: true }).click()
    await expect(page.getByText('2:143:45')).toBeVisible()
    await next.evaluate((word) => word.scrollIntoView({ block: 'center' }))
    const before = await next.boundingBox()

    await pane.getByRole('button', { name: 'قَدۡ', exact: true }).click()

    await expect(page.getByText('2:144:1')).toBeVisible()
    expect(await next.boundingBox()).toEqual(before)
  })
}

test('Adaptive keeps aayah 6 in the accessible reading order between its last word and the next aayah', async ({
  page,
}) => {
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
  const pane = page.getByRole('region', { name: 'Adaptive' })
  await expect(pane.getByRole('button').first()).toBeVisible()

  const readingOrder = await pane.ariaSnapshot()

  expect(readingOrder).toMatch(/button "يُؤۡمِنُونَ".*۝٦.*button "خَتَمَ"/su)
  expect(readingOrder.match(/۝٦/gu)).toHaveLength(1)
})

test('editing the page field leaves independently scrolled panes in place', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Compare' }).click()
  const strict = page.getByRole('region', { name: 'Strict Mushaf' })
  const adaptive = page.getByRole('region', { name: 'Adaptive' })
  await adaptive.getByRole('button').first().click()
  await strict.evaluate((pane) => pane.scrollTo(0, 120))
  await adaptive.evaluate((pane) => pane.scrollTo(0, 200))

  await page.getByRole('spinbutton', { name: 'Page number' }).fill('22')

  expect(await strict.evaluate((pane) => pane.scrollTop)).toBe(120)
  expect(await adaptive.evaluate((pane) => pane.scrollTop)).toBe(200)
})

test('clicking the opening word of page 3 in Adaptive selects 2:6:1', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Adaptive' }).click()
  const pane = page.getByRole('region', { name: 'Adaptive' })
  const canvas = pane.locator('canvas').first()
  await expect(canvas).toBeVisible()
  const point = await canvas.evaluate((node) => {
    const box = node.getBoundingClientRect()

    return { x: box.right - 14, y: box.top + box.height / 2 }
  })

  await page.mouse.click(point.x, point.y)

  await expect(page.getByText('2:6:1')).toBeVisible()
  await expect(
    pane.getByRole('button', { pressed: true }),
  ).toHaveAccessibleName('إِنَّ')
})

test('both panes reveal the same selection from either direction after zoom and width changes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Compare' }).click()

  const strict = page.getByRole('region', { name: 'Strict Mushaf' })
  const adaptive = page.getByRole('region', { name: 'Adaptive' })
  const last = { name: 'مُهۡتَدِينَ', exact: true }
  const first = { name: 'إِنَّ', exact: true }
  const selected = page.getByRole('button', { ...last, pressed: true })

  await strict.getByRole('button', last).click()

  await expect(selected).toHaveCount(2)
  await expect(adaptive.getByRole('button', last)).toBeInViewport()
  await expect(page.getByText('2:16:11')).toBeVisible()

  const before = await adaptive.locator('canvas').count()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('slider').press('Home')

  await expect
    .poll(() => adaptive.locator('canvas').count())
    .toBeGreaterThan(before + 5)
  await expect(adaptive.getByRole('button', last)).toBeInViewport()
  await expect(selected).toHaveCount(2)

  await adaptive.getByRole('button', first).click()

  await expect(
    strict.getByRole('button', { ...first, pressed: true }),
  ).toBeInViewport()
  await expect(selected).toHaveCount(0)
  await expect(page.getByText('2:6:1')).toBeVisible()
})

test('a concealed split word has one missing-word cue per pane through reflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('./digitalkhatt/?page=451')
  await page.getByRole('button', { name: 'Compare' }).click()
  await page.getByRole('slider').press('Home')
  const zoom = page.getByRole('button', { name: 'Zoom in' })

  for (let step = 0; step < 10; step++) await zoom.click()

  const adaptive = page.getByRole('region', { name: 'Adaptive' })
  const halves = adaptive.getByRole('button', { name: 'إِلۡ يَاسِينَ' })
  await expect(halves).toHaveCount(2)
  await halves.last().click()

  await page.getByRole('button', { name: 'Hide word' }).click()

  await expect(halves).toHaveCount(0)
  await expect(page.getByText('Missing word')).toHaveCount(2)
  await page.getByRole('button', { name: 'Reset' }).click()
  await page.getByRole('slider').press('End')
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()

  await expect(adaptive.getByText('Missing word')).toHaveCount(1)
  await expect(halves).toHaveCount(0)

  await page.getByRole('button', { name: 'Reveal (1)' }).click()

  await expect(halves.first()).toBeVisible()
})

test('one half of a split word selects 37:130:3 and the other clears it on page 451', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./digitalkhatt/?page=451')
  await page.getByRole('button', { name: 'Compare' }).click()
  await page.getByRole('slider').press('Home')
  const zoom = page.getByRole('button', { name: 'Zoom in' })

  for (let step = 0; step < 10; step++) await zoom.click()

  const adaptive = page.getByRole('region', { name: 'Adaptive' })
  const halves = adaptive.getByRole('button', { name: 'إِلۡ يَاسِينَ' })
  await expect(halves).toHaveCount(2)
  const printed = page
    .getByRole('region', { name: 'Strict Mushaf' })
    .getByRole('button', { name: 'إِلۡ يَاسِينَ' })

  await halves.first().click()

  await expect(printed).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('37:130:3')).toBeVisible()

  await halves.last().click()

  await expect(printed).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText('37:130:3')).toHaveCount(0)
})

test('dragging the page narrower shrinks the print and reflows Adaptive at the same zoom', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Compare' }).click()

  const print = page.getByRole('region', { name: 'Page 3' })
  const lines = page.getByRole('region', { name: 'Adaptive' }).locator('canvas')
  await expect(lines.first()).toBeVisible()
  const originalLines = await lines.count()
  const originalWidth = await print.evaluate((sheet) => sheet.clientWidth)
  const slider = page.getByRole('slider', { name: 'Page width' })
  await expect(slider).toBeVisible()
  const track = await slider.evaluate((input) => {
    const { left, right, top, height } = input.getBoundingClientRect()

    return { left, right, middle: top + height / 2 }
  })

  await page.mouse.move(track.right - 8, track.middle)
  await page.mouse.down()
  await page.mouse.move(track.left + 12, track.middle, { steps: 8 })
  await page.mouse.up()

  expect(await print.evaluate((sheet) => sheet.clientWidth)).toBeLessThan(
    originalWidth,
  )
  await expect.poll(() => lines.count()).toBeGreaterThan(originalLines)
  await expect(page.getByText('Adaptive 100%')).toBeVisible()
})

test('the width slider scales a height-limited desktop sheet to 60% with Home', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./digitalkhatt/?page=3')
  const print = page.getByRole('region', { name: 'Page 3' })
  const original = await print.evaluate(
    (sheet) => sheet.getBoundingClientRect().width,
  )

  await page.getByRole('slider', { name: 'Page width' }).press('Home')

  await expect(page.getByText('Page width 60%')).toBeVisible()
  expect(
    await print.evaluate((sheet) => sheet.getBoundingClientRect().width),
  ).toBeCloseTo(original * 0.6, 0)
})

test('places the printed sheet at least 280px wide to the left of adaptive text in landscape', async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Compare' }).click()

  const printed = page.getByRole('region', { name: 'Page 3' })
  const adaptive = page.getByRole('region', { name: 'Adaptive' })
  await expect(adaptive.locator('canvas').first()).toBeVisible()

  const sheet = await printed.boundingBox()
  const pane = await adaptive.boundingBox()
  expect(sheet?.width).toBeGreaterThanOrEqual(280)
  expect(sheet?.x).toBeLessThan(pane?.x ?? 0)
})

test('shows printed page 3 and adaptive text in the embedded catalogue', async ({
  page,
}) => {
  await page.goto(
    './storybook/iframe.html?id=prototypes-digitalkhatt--compare&viewMode=story',
  )

  await expect(page.getByRole('region', { name: 'Page 3' })).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Adaptive' }).locator('canvas').first(),
  ).toBeVisible()
})

test('offers the printed page when DigitalKhatt cannot load its font data', async ({
  page,
}) => {
  await page.route('**/*dkayahwasm*.data*', (route) => route.abort())
  await page.goto('./digitalkhatt/?page=3')
  await page.getByRole('button', { name: 'Adaptive' }).click()

  await expect(page.getByRole('alert')).toContainText(
    'Adaptive text is unavailable',
  )
  await page.getByRole('button', { name: 'Strict Mushaf' }).click()

  await expect(page.getByRole('region', { name: 'Page 3' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

for (const viewport of [
  { width: 390, height: 780 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`fits the complete printed page after refresh and reflows the comparison at ${viewport.width} × ${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.goto('./digitalkhatt/?page=3')
    await expect(page.getByRole('region', { name: 'Page 3' })).toBeVisible()
    await page.reload()

    const strict = page.getByRole('region', { name: 'Strict Mushaf' })
    await expect(strict.getByRole('region', { name: 'Page 3' })).toBeVisible()
    expect(
      await strict.evaluate((node) => node.scrollHeight - node.clientHeight),
    ).toBeLessThanOrEqual(1)
    const originalWidth = await strict
      .getByRole('region', { name: 'Page 3' })
      .evaluate((node) => node.clientWidth)

    const next = page.getByRole('button', { name: 'Next page' })
    const previous = page.getByRole('button', { name: 'Previous page' })
    await expectNextOnLeft(next, previous)
    await next.click()
    await expect(page.getByRole('region', { name: 'Page 4' })).toBeVisible()
    await previous.click()
    await page.getByRole('button', { name: 'Compare' }).click()

    const pane = page.getByRole('region', { name: 'Adaptive' })
    const renderedLines = pane.locator('canvas')
    await expect(renderedLines.first()).toBeVisible()
    const before = await renderedLines.count()
    const printed = await strict
      .getByRole('region', { name: 'Page 3' })
      .boundingBox()
    expect(printed?.width).toBeCloseTo(originalWidth, 0)
    expect(await pane.evaluate((node) => node.clientHeight)).toBeGreaterThan(
      (await strict.evaluate((node) => node.clientHeight)) * 1.4,
    )

    await page.getByRole('button', { name: 'Zoom in' }).click()
    await page.getByRole('button', { name: 'Zoom in' }).click()

    await expect.poll(() => renderedLines.count()).toBeGreaterThan(before)
    expect(
      await strict.getByRole('region', { name: 'Page 3' }).boundingBox(),
    ).toEqual(printed)
    expect(
      await pane.evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBe(0)
  })
}
