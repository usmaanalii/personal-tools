import { expect, test } from '@playwright/test'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'

test('guests can start a review of a page word and see when results disappear', async ({
  page,
}) => {
  await page.goto('quran-vocabulary-tracker/?page=1')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  const review = page.getByRole('dialog', { name: 'Review' })

  await page.getByRole('button', { name: 'Review', exact: true }).click()
  await review.getByRole('checkbox', { name: /1:1:1 / }).check()
  await review.getByRole('button', { name: 'Start review' }).click()

  await expect(review.getByText('Word 1 of 1')).toBeVisible()
  await expect(review.getByText('بِسۡمِ')).toBeVisible()
  await expect(
    review.getByText('Results disappear when you close Review.'),
  ).toBeVisible()
})

test('a narrow phone shows Multiple choice and the partial round action above the fold', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('quran-vocabulary-tracker/?page=3')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  const review = page.getByRole('dialog', { name: 'Review' })

  await review.getByRole('checkbox', { name: /2:7:1 / }).check()
  await review.getByRole('checkbox', { name: /2:7:4 / }).check()
  const mode = review.getByRole('button', { name: 'Multiple choice' })

  await mode.press('Enter')

  await expect(mode).toBeInViewport({ ratio: 1 })
  await expect(
    review.getByRole('button', { name: 'Start with 1 word' }),
  ).toBeInViewport({ ratio: 1 })

  await review.getByRole('button', { name: 'Start with 1 word' }).press('Enter')

  await expect(review.getByText('Which meaning fits here?')).toBeFocused()
  await expect(
    review.getByRole('button', { name: 'their hearts' }),
  ).toBeInViewport({ ratio: 1 })
})

test('a short phone shows all choices and the “I don’t know” action', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('quran-vocabulary-tracker/?page=3')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  const review = page.getByRole('dialog', { name: 'Review' })
  await review.getByRole('checkbox', { name: /2:7:4 / }).check()
  await review.getByRole('button', { name: 'Start review' }).click()

  await review.getByRole('button', { name: 'Show choices' }).click()

  for (const name of [
    'their hearts',
    'their hearing',
    'their vision',
    'I don’t know',
  ]) {
    await expect(review.getByRole('button', { name })).toBeInViewport({
      ratio: 1,
    })
  }
})

test('adaptive results leave space above the Arabic and keep retry in view on a short phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('quran-vocabulary-tracker/?page=3')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  const review = page.getByRole('dialog', { name: 'Review' })
  const press = (name: string) =>
    review.getByRole('button', { name, exact: true }).click()
  await press('Multiple choice')
  await review.getByRole('checkbox', { name: /2:7:4 / }).check()
  await review.getByRole('checkbox', { name: /2:7:6 / }).check()
  await press('Start review')
  await press('their hearts')
  await press('Next word')
  await press('their vision')

  await press('See results')

  const prompt = review.getByRole('heading', { name: 'Try this word again' })
  const arabic = review.getByText('سَمۡعِهِمۡۖ', { exact: true })

  await expect(prompt).toBeVisible()
  await expect(arabic).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => document.fonts.ready)
  const bottom = await prompt.evaluate(
    (node) => node.getBoundingClientRect().bottom,
  )
  const top = await arabic.evaluate((node) => node.getBoundingClientRect().top)

  expect(top - bottom).toBeGreaterThanOrEqual(16)
  const retry = review.getByRole('button', { name: 'Retry 1 word' })
  await expect(retry).toBeInViewport({ ratio: 1 })

  await review.getByText('Recognised word', { exact: true }).click()

  await expect(review.getByText('their hearts')).toBeVisible()
  await expect(retry).toBeInViewport({ ratio: 1 })
})

test('keyboard feedback describes both the chosen meaning and the correction', async ({
  page,
}) => {
  await page.goto('quran-vocabulary-tracker/?page=3')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('button', { name: 'Review', exact: true }).press('Enter')
  const review = page.getByRole('dialog', { name: 'Review' })
  await review.getByRole('checkbox', { name: /2:7:4 / }).press('Space')
  await review.getByRole('button', { name: 'Start review' }).press('Enter')
  await review.getByRole('button', { name: 'Show choices' }).press('Enter')

  await review.getByRole('button', { name: 'their hearing' }).press('Enter')

  const feedback = review.getByRole('heading', { name: 'Review again' })
  await expect(feedback).toBeFocused()
  await expect(feedback).toHaveAccessibleDescription(
    'Your answer their hearing Correct answer their hearts',
  )
})

test('the selected Adaptive word stays legible over its highlight and keeps arrow navigation after lookup', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/qul/english-wbw-translation.json', (route) =>
    route.fulfill({ json: { '1:1:1': 'In the name' } }),
  )
  await page.goto('quran-vocabulary-tracker/?page=1')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('button', { name: /Reading settings/ }).click()
  await page.getByRole('button', { name: 'Adaptive', exact: true }).click()
  await page.getByRole('button', { name: 'Back to reading' }).click()
  const first = page.getByRole('button', { name: 'بِسۡمِ', exact: true })

  await first.click()

  await expect(
    page.getByRole('dialog', { name: 'Word meaning' }).getByText('In the name'),
  ).toBeVisible()

  const selection = await first.screenshot()
  const colours = await page.evaluate(
    async (source) => {
      const image = new Image()
      image.src = source
      await image.decode()
      const { width, height } = image
      const context = new OffscreenCanvas(width, height).getContext('2d')

      if (!context) throw new Error('Cannot sample the selected word')

      context.drawImage(image, 0, 0)
      const pixels = new DataView(
        context.getImageData(0, 0, width, height).data.buffer,
      )
      const samples = Array.from({ length: width * height }, (_, index) => ({
        red: pixels.getUint8(index * 4),
        green: pixels.getUint8(index * 4 + 1),
        blue: pixels.getUint8(index * 4 + 2),
      }))

      return {
        darkInk:
          samples.filter(({ green }) => green < 90).length / samples.length,
        highlight:
          samples.filter(
            ({ red, green, blue }) => green > 200 && green > red && blue < 180,
          ).length / samples.length,
      }
    },
    `data:image/png;base64,${selection.toString('base64')}`,
  )

  expect(colours.darkInk).toBeGreaterThan(0.01)
  expect(colours.highlight).toBeGreaterThan(0.2)

  await page.keyboard.press('Escape')

  await expect(first).toBeFocused()
  await expect(first).toHaveAttribute('tabindex', '0')
  await page.keyboard.press('ArrowLeft')
  await expect(
    page.getByRole('button', { name: 'ٱللَّهِ', exact: true }).first(),
  ).toBeFocused()
  await expect(first).toHaveAttribute('tabindex', '-1')
})

test('keeps Find beside the page controls and returns focus when the toolbar closes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('quran-vocabulary-tracker/?page=3')
  const controls = page.getByRole('region', { name: 'Reading controls' })
  await expect(page.getByRole('region', { name: 'Page 3' })).toBeVisible()

  await page.getByRole('main').click({ position: { x: 3, y: 350 } })

  await expect(controls).toBeVisible()
  const find = page
    .getByRole('navigation', { name: 'Page navigation' })
    .getByRole('button', { name: 'Find' })
  const menu = controls.getByRole('button', { name: 'Page menu' })
  const font = await menu.evaluate((el) => getComputedStyle(el).fontSize)
  const close = controls.getByRole('button', { name: 'Close reading controls' })

  await expect(find).toBeInViewport({ ratio: 1 })
  await expect(find).toHaveCSS('width', '44px')
  await expect(find).toHaveCSS('height', '44px')
  expect((await controls.boundingBox())?.height).toBeLessThanOrEqual(192)
  await expect(controls.getByRole('link', { name: 'Home' })).toBeVisible()
  await expect(controls.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await expect(close).toHaveCSS('width', '44px')

  for (const link of await controls.getByRole('link').all()) {
    await expect(link).toHaveCSS('font-size', font)
    await expect(link).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(link).toHaveCSS('border-width', '0px')
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  }

  await close.press('Enter')

  await expect(controls).toBeHidden()
  await expect(
    page.getByRole('button', { name: 'Show controls' }),
  ).toBeFocused()
})

test('shows page 3 once without clipping when controls open and close', async ({
  page,
}) => {
  await page.setViewportSize({ width: 483, height: 966 })
  await page.goto('quran-vocabulary-tracker/?page=3')
  const printed = page.getByRole('main').getByText('3', { exact: true })
  const counter = page.getByRole('button', { name: 'Page 3 / 604' })
  const margin = { position: { x: 3, y: 350 } }
  await expect(printed).toBeInViewport({ ratio: 1 })

  await page.getByRole('main').click(margin)

  await expect(printed).toBeHidden()
  await expect(counter).toBeInViewport({ ratio: 1 })

  await page.getByRole('main').click(margin)

  await expect(counter).not.toBeInViewport()
  await expect(printed).toBeVisible()
  await expect(printed).toBeInViewport({ ratio: 1 })
})

test('keeps the last word in place when a margin click toggles the controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('quran-vocabulary-tracker/?page=320')
  const sheet = page.getByRole('region', { name: 'Page 320' })
  const last = sheet.getByRole('button').last()
  await expect(last).toBeInViewport({ ratio: 1 })
  const before = await last.boundingBox()
  const margin = { position: { x: 3, y: 350 } }

  await page.getByRole('main').click(margin)

  await expect(
    page.getByRole('region', { name: 'Reading controls' }),
  ).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Next page' })).toBeInViewport()
  expect(await last.boundingBox()).toEqual(before)

  await page.getByRole('main').click(margin)

  await expect(
    page.getByRole('button', { name: 'Next page' }),
  ).not.toBeInViewport()
  expect(await last.boundingBox()).toEqual(before)
})

for (const viewport of [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1440, height: 900 },
]) {
  test(`keeps the selected line and gloss visible at ${viewport.width} × ${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.route('**/qul/english-wbw-translation.json', (route) =>
      route.fulfill({ json: { '2:126:30': 'the destination' } }),
    )
    await page.goto('quran-vocabulary-tracker/?page=19')
    const print = page.getByRole('region', { name: 'Page 19' })
    const word = print.getByRole('button', { name: 'ٱلۡمَصِيرُ', exact: true })
    const reading = page.getByRole('main')
    await word.scrollIntoViewIfNeeded()
    const initialScroll = await reading.evaluate((element) => element.scrollTop)
    const before = await print.boundingBox()

    await word.click()

    const details = page.getByRole('dialog', { name: 'Word meaning' })
    await expect(details.getByText('the destination')).toBeInViewport({
      ratio: 1,
    })
    await expect(word).toBeInViewport({ ratio: 1 })
    await expect(word).toHaveCSS('background-color', 'rgb(217, 237, 158)')
    const line = await word.boundingBox()
    const annotation = await details.boundingBox()
    const after = await print.boundingBox()

    if (!before || !after || !line || !annotation) {
      throw new Error('The Mushaf word or annotation has no rendered bounds')
    }

    expect(after.width).toBeCloseTo(before.width, 1)
    expect(
      line.x + line.width <= annotation.x ||
        line.y + line.height <= annotation.y,
    ).toBe(true)

    await page.keyboard.press('Escape')

    await expect(details).toBeHidden()
    await expect(word).toBeFocused()
    await expect
      .poll(() => reading.evaluate((element) => element.scrollTop))
      .toBe(initialScroll)
  })
}

test('keeps the last line of 2:126 above the meaning when the phone viewport shrinks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 430, height: 932 })
  await page.route('**/qul/english-wbw-translation.json', (route) =>
    route.fulfill({ json: { '2:126:30': '(is) the destination' } }),
  )

  await page.goto('quran-vocabulary-tracker/?page=19')
  const word = page.getByRole('main').getByRole('button', {
    name: 'ٱلۡمَصِيرُ',
    exact: true,
  })

  const lastLine = word.locator('..')
  await word.click()
  const gloss = page.getByText('(is) the destination', { exact: true })
  await expect(gloss).toBeVisible()

  await page.setViewportSize({ width: 430, height: 760 })

  await expect(lastLine).toBeInViewport({ ratio: 1 })
  await expect(gloss).toBeInViewport({ ratio: 1 })
})

test('loads Geist for the reader controls while keeping the page in its QUL font', async ({
  page,
}) => {
  await page.goto('quran-vocabulary-tracker/?page=19')
  const controls = page.getByRole('button', { name: 'Show controls' })
  const print = page.getByRole('region', { name: 'Page 19' })

  await expect(controls).toHaveCSS('font-family', /^Geist,/)
  expect(
    await page.evaluate(
      async () => (await document.fonts.load('600 14px Geist')).length,
    ),
  ).toBeGreaterThan(0)
  await expect(print).toHaveCSS('font-family', /QulPage19/)
})

test('returns focus to Find on the same page when its script fails to load', async ({
  page,
}) => {
  await page.goto('quran-vocabulary-tracker/?page=3')
  const reading = page.getByRole('region', { name: 'Page 3' })
  await expect(reading).toBeVisible()
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  const find = page.getByRole('button', { name: 'Find', exact: true })
  await page.route('**/*.js', (route) => route.abort())

  await find.press('Enter')

  await expect(page.getByRole('alert')).toContainText('Find could not load')
  const back = page.getByRole('button', { name: 'Back to reading' })
  await expect(back).toBeFocused()

  await page.keyboard.press('Enter')

  await expect(reading).toBeVisible()
  await expect(find).toBeFocused()
})

test('opens Find as a full-screen destination and returns to reading', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('quran-vocabulary-tracker/?page=19')

  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('button', { name: 'Find', exact: true }).click()

  const find = page.getByRole('dialog', { name: 'Find' })
  await expect(find).toHaveCSS('height', '844px')
  const destinations = find.getByRole('navigation', {
    name: 'Study destinations',
  })
  await expect(destinations.getByText('Find')).toHaveAttribute(
    'aria-current',
    'page',
  )
  await destinations.getByRole('button', { name: 'Read' }).click()

  await expect(find).toBeHidden()
  await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()
})

test('aligns the Arabic and English chapter names in Find on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )

  await page.goto('quran-vocabulary-tracker/?page=19')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('button', { name: 'Find', exact: true }).click()

  const chapter = page.getByRole('link', { name: /Al-Fātiḥah/ })
  const getTextLeft = (name: string) =>
    chapter.getByText(name).evaluate((label) => {
      const range = document.createRange()
      range.selectNodeContents(label)

      return range.getBoundingClientRect().left
    })

  const [arabic, english] = await Promise.all([
    getTextLeft(chapters[0].arabic),
    getTextLeft(chapters[0].name),
  ])

  expect(arabic).toBeCloseTo(english, 0)
})

test('opens Find from the Vocabulary navigation and closes it at the saved place', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem('quran-vocabulary-page', '19'),
  )
  await page.goto('quran-vocabulary-tracker/library/')

  await expect(page.getByRole('banner')).toHaveCount(1, { timeout: 3000 })
  const destinations = page.getByRole('navigation', {
    name: 'Study destinations',
  })
  await destinations
    .getByRole('link', { name: 'Find' })
    .click({ timeout: 3000 })

  const find = page.getByRole('dialog', { name: 'Find' })
  await expect(find).toBeVisible()
  await find.getByRole('button', { name: 'Read', exact: true }).click()
  await expect(find).toBeHidden()
  await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()
  await page.reload()
  await expect(find).toBeHidden()
})

test('shows reading layout in the page menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('quran-vocabulary-tracker/?page=19')

  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('button', { name: /Reading settings/ }).click()

  const settings = page.getByRole('dialog', { name: 'Menu' })
  await expect(settings.getByText('Reading layout')).toBeVisible({
    timeout: 3000,
  })
})
