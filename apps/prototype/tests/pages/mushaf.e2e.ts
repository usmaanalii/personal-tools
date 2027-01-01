import { expect, test, type Page } from '@playwright/test'
import { expectNextOnLeft } from '../reading-navigation'

async function openReadingSettings(page: Page) {
  await expect(
    page.getByRole('button', { name: /Reading settings/ }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: 'Page menu' }).press('Enter')
  const menu = page.getByRole('dialog', { name: 'Menu' })

  await menu.getByRole('button', { name: /Reading settings/ }).click()
}

for (const route of ['qul-resource-browser', 'quran-com-content-explorer']) {
  test(`${route} keeps the enlarged word visible above its details on a narrow screen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 650 })
    await page.goto(`./${route}/?page=3`)
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true })

    await openReadingSettings(page)
    await button('Adaptive').click()
    await page.getByRole('slider', { name: 'Text size' }).press('End')
    await button('Done').click()
    await expect(button('Page menu')).toBeFocused()

    await button('Hide page controls').press('Enter')
    const sheet = page.getByRole('region', { name: 'Page 3' })
    await expect(sheet.locator('canvas').first()).toBeVisible()
    const word = sheet.getByRole('button', { name: 'مُهۡتَدِينَ', exact: true })
    await word.click()

    await expect(page.getByText('2:16:11', { exact: true })).toBeVisible()
    const details =
      route === 'qul-resource-browser'
        ? page.getByRole('region', { name: 'Resources' })
        : page.getByRole('complementary')
    const top = await details.evaluate(
      (node) => node.getBoundingClientRect().top,
    )

    expect(
      await word.evaluate((node) => node.getBoundingClientRect().bottom),
    ).toBeLessThanOrEqual(top)
  })
}

test('keeps the page skeleton in place and hides fallback lettering while Adaptive loads', async ({
  page,
}) => {
  await page.clock.install()
  const font = Promise.withResolvers<void>()
  await page.route('**/*dkayahwasm*.data*', async (route) => {
    await font.promise
    await route.continue()
  })

  await page.goto('./quran-vocabulary-tracker/?page=604')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await openReadingSettings(page)
  const sheet = page.getByRole('region', { name: 'Page 604' })
  const passage = sheet.getByText(/^قُلۡ هُوَ ٱللَّهُ/)
  const loading = page.getByRole('status')
  const skeleton = loading.locator('[data-slot="skeleton"]').first()
  const data = Promise.withResolvers<void>()
  const script = Promise.withResolvers<void>()
  await page.route('**/*.js', async (route) => {
    await script.promise
    await route.continue()
  })

  try {
    await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
    await page.getByRole('button', { name: 'Back to reading' }).click()

    await expect(skeleton).toBeInViewport()

    const firstLine = await skeleton.boundingBox()
    script.resolve()
    await passage.waitFor({ state: 'attached' })

    await expect(passage).toBeHidden()
    expect(await skeleton.boundingBox()).toEqual(firstLine)

    await page.route('**/qul-1405h/p604.json', async (route) => {
      await data.promise
      await route.continue()
    })

    await page.reload({ waitUntil: 'domcontentloaded' })

    await expect(skeleton).toBeInViewport()
    expect(await skeleton.boundingBox()).toEqual(firstLine)

    data.resolve()
    await passage.waitFor({ state: 'attached' })

    expect(await skeleton.boundingBox()).toEqual(firstLine)

    await page.clock.fastForward(10_000)

    await expect(loading).toContainText('Still loading adaptive text')
    await expect(passage).toBeHidden()
    await expect(page.getByRole('alert')).toHaveCount(0)
  } finally {
    data.resolve()
    script.resolve()
    font.resolve()
  }

  await expect(sheet.locator('canvas').first()).toBeVisible()
  await expect(
    sheet.getByRole('button', { name: 'هُوَ', exact: true }),
  ).toBeVisible()
  await expect(loading).toHaveCount(0)
})

for (const route of ['quran-vocabulary-tracker', 'digitalkhatt']) {
  test(`${route} turns forward and back in Adaptive without flashing the page skeleton`, async ({
    page,
  }) => {
    await page.goto(`./${route}/?page=25`)

    if (route === 'quran-vocabulary-tracker') {
      await page.getByRole('button', { name: 'Show controls' }).press('Enter')
      await openReadingSettings(page)
    }

    await page.getByRole('button', { name: 'Adaptive', exact: true }).click()

    if (route === 'quran-vocabulary-tracker')
      await page.getByRole('button', { name: 'Back to reading' }).click()

    const firstWord = (number: number) => {
      const name = route === 'digitalkhatt' ? 'Adaptive' : `Page ${number}`
      const words = page.getByRole('region', { name, exact: true })

      return words.getByRole('button').first()
    }

    await expect(firstWord(25)).toHaveAccessibleName('إِنَّ')

    const flashed = await page.evaluateHandle(() => {
      let status: string | null = null
      const observer = new MutationObserver(() => {
        const line = document.querySelector(
          '[role="status"] [data-slot="skeleton"]',
        )

        if (line?.getClientRects().length)
          status = line.closest('[role="status"]')?.textContent ?? 'Skeleton'
      })

      observer.observe(document.body, { childList: true, subtree: true })

      return () => {
        observer.disconnect()

        return status
      }
    })

    await page.getByRole('button', { name: 'Next page' }).press('Enter')
    await expect(firstWord(26)).toHaveAccessibleName('وَإِذَا')
    await page.getByRole('button', { name: 'Previous page' }).press('Enter')

    await expect(firstWord(25)).toHaveAccessibleName('إِنَّ')
    expect(await flashed.evaluate((stop) => stop())).toBeNull()
  })
}

test('keeps printed words usable when the adaptive font fails', async ({
  page,
}) => {
  await page.route('**/*dkayahwasm*.data*', (route) => route.abort())
  await page.goto('./mushaf-reader/?page=1')
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await openReadingSettings(page)

  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()

  await expect(page.getByRole('alert')).toContainText('Showing Strict Mushaf')
  await openReadingSettings(page)
  await expect(
    page.getByRole('button', { name: 'Strict Mushaf', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Close page controls' }).click()
  await page.getByRole('button', { name: 'بِسۡمِ', exact: true }).click()
  await expect(page.getByText('1:1:1', { exact: true })).toBeVisible()
})

test('holding a reflowed aayah marker opens the matching details', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-reader/?page=1')
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await openReadingSettings(page)
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Close page controls' }).click()
  const marker = page.getByRole('button', { name: 'Aayah 1:2' })
  const bounds = await marker.boundingBox({ timeout: 5000 })
  if (!bounds) throw new Error('Missing marker')
  const device = await page.context().newCDPSession(page)
  await device.send('Emulation.setTouchEmulationEnabled', { enabled: true })

  await device.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
    ],
  })

  await expect(page.getByRole('dialog', { name: 'Aayah 1:2' })).toBeVisible()
  await device.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
})

test('a two-finger pinch keeps the printed page at its fitted size', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-reader/?page=19')
  const sheet = page.getByRole('region', { name: 'Page 19' })
  const width = await sheet.evaluate(
    (element) => element.getBoundingClientRect().width,
  )
  const device = await page.context().newCDPSession(page)
  await device.send('Emulation.setTouchEmulationEnabled', { enabled: true })

  await device.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 145, y: 410 },
      { x: 245, y: 410 },
    ],
  })
  await device.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: 120, y: 410 },
      { x: 270, y: 410 },
    ],
  })
  await device.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })

  const after = await sheet.evaluate(async (element) => {
    await new Promise(requestAnimationFrame)

    return element.getBoundingClientRect().width
  })

  expect(after).toBe(width)
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1)
})

test('keeps the last word visible above its details after adaptive resizing', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-reader/?page=19')
  const word = page.getByRole('button', { name: 'ٱلۡمَصِيرُ', exact: true })
  await word.click()
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')

  await openReadingSettings(page)
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
  await page.getByRole('button', { name: 'Increase text size' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Close page controls' }).click()

  await expect(word).toHaveAttribute('aria-pressed', 'true')
  await expect(word).toBeInViewport({ ratio: 1 })
  const details = page.getByRole('region', { name: 'Selected word' })
  const top = await details.evaluate(
    (element) => element.getBoundingClientRect().top,
  )

  expect(
    await word.evaluate((element) => element.getBoundingClientRect().bottom),
  ).toBeLessThanOrEqual(top)
})

test('keeps the selected word through adaptive reflow and restores focus to its new position', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-reader/?page=1')
  const word = page.getByRole('button', { name: 'بِسۡمِ', exact: true })
  await word.press('Enter')
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')

  await openReadingSettings(page)
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
  await page.getByRole('button', { name: 'Increase text size' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Close page controls' }).click()
  await page.getByRole('button', { name: 'Close word details' }).click()

  await expect(word).toBeFocused()
  await page.reload()
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await openReadingSettings(page)
  await expect(
    page.getByRole('button', { name: 'Adaptive', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Close page controls' }).click()
  await word.click()
  await expect(page.getByText('1:1:1', { exact: true })).toBeVisible()
})

test('the Arabic surah title and aayah controls still work without the title font', async ({
  page,
}) => {
  await page.route('**/*surah-name-v1*.woff2*', (route) => route.abort())
  const failure = page.waitForEvent('requestfailed', (request) =>
    request.url().includes('surah-name-v1'),
  )

  await page.goto('./mushaf-reader/?page=483')
  await failure

  await expect(page.getByRole('heading', { name: /الشورى/ })).toHaveText(
    'سُورَةُ الشورى',
  )

  await page.getByRole('button', { name: 'Aayah 42:1', exact: true }).click()

  await expect(page.getByRole('dialog', { name: 'Aayah 42:1' })).toBeVisible()
})

for (const [route, explorer] of [
  ['qul-resource-browser', 'QUL Explorer'],
  ['quran-com-content-explorer', 'Quran.com Explorer'],
] as const) {
  test(`${route} restores focus to the reflowed selection and remembers Adaptive on reload`, async ({
    page,
  }) => {
    await page.goto(`./${route}/`)
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true })
    await button('بِسۡمِ').click()

    await openReadingSettings(page)
    await button('Adaptive').click()
    await button('Done').click()

    await expect(page.locator('canvas').first()).toBeVisible()
    await expect(button('بِسۡمِ')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('1:1:1', { exact: true })).toBeVisible()

    await button(
      route === 'qul-resource-browser' ? 'Close selection' : 'Close details',
    ).click()

    await expect(button('بِسۡمِ')).toBeFocused()

    await page.reload()

    await expect(page.locator('canvas').first()).toBeVisible()
    await openReadingSettings(page)
    await expect(
      page.getByText(`Only in ${explorer} on this device`),
    ).toBeVisible()
  })
}

test('the 1421H surah title switches to local V2 calligraphy in QUL Explorer', async ({
  page,
}) => {
  await page.goto('./qul-resource-browser/')
  await page.getByRole('button', { name: 'Go to' }).click()
  const font = page.waitForResponse(
    (response) => response.url().includes('surah-name-v2'),
    { timeout: 4000 },
  )

  await page.getByLabel('Mushaf edition').selectOption({ label: 'QUL 1421H' })
  await page.getByRole('button', { name: 'Close panel' }).click()
  const response = await font

  expect(response.ok()).toBe(true)
  expect(new URL(response.url()).origin).toBe(new URL(page.url()).origin)
  await expect(page.getByRole('heading', { name: /الفاتحة/ })).toHaveText(
    'surah001',
  )
})

test('the 1405H surah title uses local V1 calligraphy without a Foundation request', async ({
  page,
}) => {
  const foundation = new Set<string>()
  page.on('request', (request) => {
    if (new URL(request.url()).hostname.endsWith('quran.foundation')) {
      foundation.add(request.url())
    }
  })
  const font = page.waitForResponse(
    (response) => response.url().includes('surah-name-v1'),
    { timeout: 5000 },
  )

  await page.goto('./mushaf-reader/?page=483')
  const response = await font

  expect(response.ok()).toBe(true)
  expect(new URL(response.url()).origin).toBe(new URL(page.url()).origin)
  await expect(page.getByRole('heading', { name: /الشورى/ })).toHaveText(
    'surah042\ue000',
  )
  expect(foundation.size).toBe(0)
})

for (const [number, name] of [
  [1, /الفاتحة/],
  [604, /الإخلاص/],
] as const) {
  test(`the surah frame on page ${number} leaves room for vowel marks`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`./mushaf-reader/?page=${number}`)
    const heading = page.getByRole('heading', { name })

    await expect(heading).toHaveText(/^surah/)
    const ink = await heading.locator('span').evaluate(async (element) => {
      const context = document.createElement('canvas').getContext('2d')

      if (!context) throw new Error('Cannot measure the Arabic title')

      const { fontSize, fontFamily } = getComputedStyle(element)
      context.font = `${fontSize} ${fontFamily}`
      await document.fonts.load(context.font, element.textContent)
      const metrics = context.measureText(element.textContent)

      return metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent
    })

    const frame = await heading.locator('svg').boundingBox()

    if (!frame) throw new Error('Missing surah frame')

    expect(ink).toBeLessThan(frame.height * 0.7)
  })
}

test('the surah frame spans the printed page and clears the basmallah on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-reader/?page=483')
  const sheet = page.getByRole('region', { name: 'Page 483' })
  const heading = sheet.getByRole('heading', { name: /الشورى/ })
  const basmallah = sheet.getByText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ')

  await expect(heading).toBeVisible()
  const [frame, paper, next] = await Promise.all([
    heading.locator('svg').boundingBox({ timeout: 3000 }),
    sheet.boundingBox(),
    basmallah.boundingBox(),
  ])

  if (!frame || !paper || !next) throw new Error('Missing page content')

  expect(frame.width).toBeGreaterThan(paper.width * 0.85)
  expect(frame.y + frame.height).toBeLessThanOrEqual(next.y)
})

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
    await page
      .getByRole('button', { name: 'Show page controls' })
      .tap({ position: { x: 3, y: 20 } })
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
    await page
      .getByRole('button', { name: 'Show page controls' })
      .tap({ position: { x: 3, y: 20 } })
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

test('keeps the Mushaf Reader title on one line beside the menu on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-reader/?page=19')

  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await page.evaluate(() => document.fonts.ready)
  const title = page.getByRole('heading', { name: 'Mushaf Reader' })
  const menu = page.getByRole('button', { name: 'Page menu' })
  const [heading, button] = await Promise.all([
    title.boundingBox(),
    menu.boundingBox(),
  ])

  if (!heading || !button) throw new Error('Missing reader header')

  expect(heading.height).toBeLessThanOrEqual(button.height)
  expect(heading.x + heading.width).toBeLessThanOrEqual(button.x)
  expect(heading.y + heading.height / 2).toBeCloseTo(
    button.y + button.height / 2,
    0,
  )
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

  test('opens controls from the blank margin on a wide screen', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('./mushaf-reader/?page=19')
    await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()

    await page
      .getByRole('button', { name: 'Show page controls' })
      .click({ position: { x: 3, y: 20 } })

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
