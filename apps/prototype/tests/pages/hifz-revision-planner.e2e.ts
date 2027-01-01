import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

test('the planner menu and an open passage share the Adaptive text size in both directions', async ({
  page,
}) => {
  await page.goto('./hifz-revision-planner/')
  const menu = page.getByRole('button', { name: 'Page menu' })
  const settings = page.getByRole('button', { name: /Reading settings/ })
  const done = page.getByRole('button', { name: 'Done', exact: true })
  const size = page.getByRole('slider', { name: 'Text size' })

  await menu.click()
  await expect(settings).toHaveAccessibleName('Reading settings Strict Mushaf')
  await settings.click()
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
  await page.getByRole('button', { name: 'Increase text size' }).click()
  await done.click()
  await openPracticePassage(page)

  await expect(page.locator('dk-text canvas').first()).toBeVisible()
  await settings.click()
  await expect(size).toHaveValue('110')

  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await done.click()
  await page.getByRole('button', { name: 'Close preview' }).click()
  await menu.click()
  await settings.click()

  await expect(size).toHaveValue('100')
})

async function openPracticePassage(page: Page) {
  await page
    .getByRole('button', { name: 'Page 291, 24 December: Due today' })
    .click()

  for (const aayah of [90, 91, 92, 93, 94, 95]) {
    await page
      .getByRole('textbox', { name: `Mistakes for aayah 17:${aayah}` })
      .fill('1')
  }

  await page.getByRole('button', { name: 'Confirm review' }).click()
  await page.getByRole('button', { name: 'Back to Today' }).click()
  await page.getByRole('button', { name: 'Mistake history' }).click()
  await page.getByRole('button', { name: 'Practice page 291' }).click()
  await page.getByRole('button', { name: 'Preview passage 17:89–96' }).click()
}

test('orders the aayaat from right to left and narrows the range with inward arrow keys', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./hifz-revision-planner/')
  await openPracticePassage(page)
  const dialog = page.getByRole('dialog')

  await dialog.getByRole('button', { name: 'Practise passage' }).click()
  await dialog.getByRole('button', { name: 'Custom range' }).click()
  const first = dialog.getByRole('slider', { name: 'First aayah' })
  const last = dialog.getByRole('slider', { name: 'Last aayah' })

  await first.press('ArrowLeft')
  await last.press('ArrowRight')

  await expect(first).toHaveAttribute('aria-valuetext', '17:90')
  await expect(last).toHaveAttribute('aria-valuetext', '17:95')

  const tickPosition = (number: string) =>
    dialog
      .getByText(number, { exact: true })
      .evaluate((tick) => tick.getBoundingClientRect().x)

  expect(await tickPosition('89')).toBeGreaterThan(await tickPosition('96'))
})

test('narrows the continuous page highlight as the first aayah moves and keeps confirmation on screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await page.goto('./hifz-revision-planner/')
  await openPracticePassage(page)
  const dialog = page.getByRole('dialog')

  await dialog.getByRole('button', { name: 'Practise passage' }).click()
  await dialog.getByRole('button', { name: 'Custom range' }).click()
  const first = dialog.getByRole('slider', { name: 'First aayah' })

  const shadedLines = () =>
    dialog
      .locator('[data-centered]')
      .evaluateAll(
        (lines) =>
          lines.filter((line) =>
            getComputedStyle(line).backgroundImage.includes('linear-gradient'),
          ).length,
      )

  await expect.poll(shadedLines).toBeGreaterThan(5)

  await first.press('End')

  await expect(first).toHaveAttribute('aria-valuetext', '17:96')
  await expect.poll(shadedLines).toBeLessThan(5)
  await expect.poll(shadedLines).toBeGreaterThan(0)
  await expect(
    dialog.getByRole('button', { name: 'Use this range' }),
  ).toBeInViewport()
})

test('the sample passage still offers manual repetitions when voice preparation fails on a narrow phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await page.route('https://tilawa.dev/**', (route) => route.abort())
  await page.goto('./hifz-revision-planner/')
  await openPracticePassage(page)
  const dialog = page.getByRole('dialog')
  const practise = dialog.getByRole('button', { name: 'Practise passage' })

  await practise.click()
  await dialog.getByRole('button', { name: 'Prepare voice tracking' }).click()

  await expect(dialog.getByRole('alert')).toContainText('practise manually')

  await dialog.getByRole('button', { name: 'Practise manually' }).click()

  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Finish' })).toBeInViewport()
  await expect(
    dialog.getByRole('button', { name: 'Close preview' }),
  ).toBeInViewport()
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true)

  await dialog.getByRole('button', { name: 'Finish' }).click()
  await expect(
    dialog.getByRole('button', { name: 'Practise again' }),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Back to preview' }).click()

  await expect(practise).toBeFocused()
})

test('Adaptive range selection narrows the shaded lines to a single aayah', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openAdaptivePassage(page)
  const dialog = page.getByRole('dialog')
  const bands = dialog.locator('[data-passage-line]')

  await dialog.getByRole('button', { name: 'Practise passage' }).click()
  await dialog.getByRole('button', { name: 'Custom range' }).click()

  await expect.poll(() => bands.count()).toBeGreaterThan(5)

  await dialog.getByRole('slider', { name: 'Last aayah' }).press('Home')

  await expect(
    dialog.getByRole('heading', { name: 'Page 291 · 17:89' }),
  ).toBeVisible()
  await expect.poll(() => bands.count()).toBeLessThan(5)
  await expect(bands.first()).toBeVisible()
})

test('Adaptive practice conceals the printed words and aayah markers until a hint', async ({
  page,
}) => {
  await openAdaptivePassage(page)
  const dialog = page.getByRole('dialog')

  await dialog.getByRole('button', { name: 'Practise passage' }).click()
  await dialog.getByRole('button', { name: 'Practise manually' }).click()

  await expect(dialog.locator('dk-text').first()).toHaveAttribute(
    'data-conceal',
    /^1+$/,
  )
  await expect(dialog.getByText('Missing word')).toHaveCount(0)

  await dialog.getByRole('button', { name: 'Hint' }).click()

  await expect(dialog.locator('dk-text').first()).toHaveAttribute(
    'data-conceal',
    /^1+01+$/,
  )
})

async function openAdaptivePassage(page: Page) {
  await page.goto('./hifz-revision-planner/')
  await openPracticePassage(page)
  await page.getByRole('button', { name: 'Reading settings' }).click()
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()

  const line = page.locator('dk-text canvas').first()
  await expect(line).toBeVisible()

  return {
    height: () =>
      line.evaluate((element) => element.getBoundingClientRect().height),
    line,
  }
}

test('trackpad pinch enlarges and shrinks Adaptive lines while an ordinary scroll moves the passage', async ({
  page,
}) => {
  const { line, height } = await openAdaptivePassage(page)
  const top = () =>
    line.evaluate((element) => element.getBoundingClientRect().top)

  const { x, y } = await page.evaluate(() => ({
    x: innerWidth / 2,
    y: innerHeight / 2,
  }))

  const original = await height()
  const device = await page.context().newCDPSession(page)
  const pinch = (deltaY: number) =>
    device.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      modifiers: 2,
      x,
      y,
      deltaX: 0,
      deltaY,
    })

  await pinch(-50)

  await expect.poll(height).toBeGreaterThan(original * 1.3)

  const enlarged = await height()
  const start = await top()

  await page.mouse.move(x, y)
  await page.mouse.wheel(0, 80)

  await expect.poll(top).toBeLessThan(start - 50)
  expect(await height()).toBe(enlarged)

  await pinch(50)

  await expect.poll(height).toBeLessThan(enlarged)
})

test('Safari trackpad gestures resize Adaptive text relative to the start of the pinch', async ({
  page,
}) => {
  const { line, height } = await openAdaptivePassage(page)
  const original = await height()
  const gesture = (type: string, scale: number) =>
    line.evaluate(
      (element, input) => {
        const event = new Event(input.type, {
          bubbles: true,
          cancelable: true,
          composed: true,
        })

        return element.dispatchEvent(
          Object.assign(event, { scale: input.scale }),
        )
      },
      { type, scale },
    )

  const allowBrowserZoom = await gesture('gesturestart', 1)
  await gesture('gesturechange', 1.6)

  await expect.poll(height).toBeGreaterThan(original * 1.4)
  expect(allowBrowserZoom).toBe(false)

  await gesture('gesturechange', 1)
  await gesture('gestureend', 1)

  await expect.poll(height).toBe(original)
})

test('continuous Adaptive shading starts after aayah 88 and covers the intervening lines through the final marker', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openAdaptivePassage(page)

  const bands = page.locator('[data-passage-line]')
  const before = page.getByRole('button', { name: 'Aayah 17:88' })
  const end = page.getByRole('button', { name: 'Aayah 17:96' })

  await expect(bands.first()).toBeVisible()

  const [rows, previous, final, line] = await Promise.all([
    bands.evaluateAll((elements) =>
      elements.map((element) => {
        const { top, right, bottom, left, width } =
          element.getBoundingClientRect()

        return { top, right, bottom, left, width }
      }),
    ),
    before.boundingBox(),
    end.boundingBox(),
    page.locator('dk-text').boundingBox(),
  ])

  const first = rows[0]
  const last = rows.at(-1)

  if (!first || !last || !previous || !final || !line)
    throw new Error('Missing passage or aayah marker')

  expect(first.right).toBeCloseTo(previous.x, 0)
  expect(first.top).toBeCloseTo(previous.y, 0)
  expect(last.left).toBeCloseTo(final.x, 0)
  expect(last.top).toBeCloseTo(final.y, 0)
  expect(rows.length).toBeGreaterThan(2)
  expect(rows.slice(1).map(({ top }) => top)).toEqual(
    rows.slice(0, -1).map(({ bottom }) => bottom),
  )

  for (const row of rows.slice(1, -1))
    expect(row.width).toBeCloseTo(line.width, 0)
})

test('opens the highlighted partial passage from practice without signing in', async ({
  page,
}) => {
  await page.goto('./hifz-revision-planner/')
  await openPracticePassage(page)

  const preview = page.getByRole('dialog')
  await expect(preview.getByRole('heading', { name: '17:89–96' })).toBeVisible()
  await expect(preview.locator('[data-highlighted=true]').first()).toBeVisible()
})

test('reloads the calendar with blocked fonts and returns keyboard focus to the overdue cell', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 })
  const slabRequests: string[] = []
  await page.route('**/*.ttf', (route) => {
    slabRequests.push(route.request().url())
    return route.abort()
  })

  await page.goto('./hifz-revision-planner/')
  await page.reload()

  const cell = page.getByRole('button', {
    name: 'Page 291, 23 December: Overdue',
  })
  await expect(cell).toBeVisible()
  const menu = page.getByRole('button', { name: 'Page menu' })
  await menu.press('Enter')
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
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
  await page.goto('./hifz-revision-planner/')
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

test('shows the simulated rest date beside a pinned page number on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('./hifz-revision-planner/')

  const calendar = page.getByRole('region', { name: 'Weekly calendar' })
  const row = calendar.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Page 289', exact: true }),
  })
  const pageNumber = row.getByRole('button', { name: 'Page 289', exact: true })
  const date = calendar.getByRole('columnheader', { name: '26 December' })
  const dateIndex = await date.evaluate((header) =>
    Array.from(header.parentElement?.children ?? []).indexOf(header),
  )
  const rest = row.getByRole('cell', { name: 'Stage 1–1 begins · Rest' })
  const before = await pageNumber.boundingBox()

  await calendar.evaluate((element) => {
    element.scrollLeft = element.scrollWidth
  })

  expect(
    await calendar.evaluate((element) => element.scrollLeft),
  ).toBeGreaterThan(0)
  await expect(rest).toHaveJSProperty('cellIndex', dateIndex)
  await expect(rest.getByText('—', { exact: true })).toBeInViewport()
  await expect(rest.getByRole('button')).toHaveCount(0)
  await expect(pageNumber).toBeInViewport()
  expect((await pageNumber.boundingBox())?.x).toBeCloseTo(before?.x ?? -1, 0)
  await expect(
    page.getByText('Simulated date · 24 December 2026'),
  ).toBeVisible()
})

test('shows the Hifz Revision Planner examples and recovers a failed save on retry', async ({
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
      `./storybook/iframe.html?id=hifz-revision-planner--${id}&viewMode=story`,
    )
    await expect(
      page.getByRole('heading', { name: title, exact: true }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
    expect(
      (await new AxeBuilder({ page }).include('main').analyze()).violations,
    ).toEqual([])
  }

  await page.goto(
    './storybook/iframe.html?id=hifz-revision-planner--saving&viewMode=story',
  )
  await expect(page.getByRole('status')).toHaveText('Saving review…')
  await page.goto(
    './storybook/iframe.html?id=hifz-revision-planner--failed-save&viewMode=story',
  )
  await expect(page.getByRole('alert')).toContainText('Could not save')
  await page.getByRole('button', { name: 'Retry save' }).press('Enter')
  await expect(page.getByRole('status')).toHaveText('Recitation recorded.')
  await page.goto(
    './storybook/iframe.html?id=hifz-revision-planner--completed&viewMode=story',
  )
  await expect(page.getByRole('status')).toHaveText('Recitation recorded.')
})

test('replaces an existing mistake count when typing after a click', async ({
  page,
}) => {
  await page.goto('./hifz-revision-planner/')
  await page
    .getByRole('button', { name: 'Page 291, 24 December: Due today' })
    .click()
  const count = page.getByRole('textbox', { name: 'Mistakes for aayah 17:91' })
  await count.fill('8')
  await page.getByRole('heading', { name: 'Review marks' }).click()
  await count.click()
  await page.getByRole('heading', { name: 'Review marks' }).click()
  await expect(count).toHaveValue('8')

  await count.click()
  await page.keyboard.type('3')

  await expect(count).toHaveValue('3')
})

test('fills the window with the ledger on a wide screen', async ({ page }) => {
  const viewport = { width: 1440, height: 900 }
  await page.setViewportSize(viewport)
  await page.goto('./hifz-revision-planner/')

  await expect(
    page.getByRole('table', { name: 'Weekly recitations' }),
  ).toBeVisible()
  const ledger = await page.getByRole('main').boundingBox()

  expect(ledger?.x).toBe(0)
  expect(ledger?.width).toBe(viewport.width)
  expect((ledger?.y ?? 0) + (ledger?.height ?? 0)).toBeGreaterThanOrEqual(
    viewport.height,
  )
})
