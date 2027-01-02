import { expect, test } from '../infrastructure/accessibility'

test('Vocabulary page coverage uses the same ink as the reading drawer on a white card', async ({
  page,
}) => {
  await page.goto(
    'iframe.html?id=prototypes-quran-vocabulary-tracker-focused-reader--reading-settings&viewMode=story',
  )
  const menu = page.getByRole('dialog', { name: 'Menu' })
  const coverage = menu.getByRole('region', {
    name: 'Known words on this page',
  })

  const ink = await menu.evaluate((element) => getComputedStyle(element).color)

  await expect(coverage).toHaveCSS('color', ink)
  await expect(coverage).toHaveCSS('background-color', 'rgb(255, 255, 255)')
})

for (const story of ['controlled-highlights', 'foundation-and-qul']) {
  test(`gives each opening word a touch target of at least 24px in ${story}`, async ({
    page,
  }) => {
    await page.goto(
      `iframe.html?id=themes-components-mushafpage--${story}&viewMode=story`,
    )
    const words = page
      .getByRole('region', { name: 'Page 1', exact: true })
      .getByRole('button')
    await expect(words.first()).toBeVisible()

    for (const width of [1280, 360, 320]) {
      await page.setViewportSize({ width, height: 800 })

      const sizes = await words.evaluateAll((buttons) =>
        buttons.map((button) => {
          const rect = button.getBoundingClientRect()

          return Math.min(rect.width, rect.height)
        }),
      )

      expect(sizes.length).toBeGreaterThan(0)
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24)
    }
  })
}

test('names the first Foundation comparison word after the printed Bismillah', async ({
  page,
}) => {
  await page.goto(
    'iframe.html?id=themes-components-mushafpage--foundation-and-qul&viewMode=story',
  )
  const reader = page.getByRole('region', { name: 'Foundation fixture reader' })
  const sheet = reader.getByRole('region', { name: 'Page 1' })

  await expect(sheet.getByRole('button').first()).toHaveAccessibleName('بِسۡمِ')
})

test('fills the space between review controls with the printed page on mobile and desktop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(
    'iframe.html?id=prototypes-quran-vocabulary-tracker-review--current-page&viewMode=story',
  )

  await page.getByRole('checkbox', { name: /2:8:2/ }).check()
  await page.getByRole('button', { name: 'In the Mushaf' }).click()
  await page.getByRole('button', { name: 'Start review' }).click()

  const sheet = page.getByRole('region', { name: 'Page 3', exact: true })
  await expect(sheet).toBeVisible()

  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport)

    const progress = await page.getByRole('progressbar').boundingBox()
    const question = await page
      .getByText('What does this word mean?')
      .boundingBox()
    const printed = await sheet.boundingBox()

    if (!progress || !question || !printed)
      throw new Error('Missing review content')

    const available = question.y - progress.y - progress.height
    expect(printed.height).toBeGreaterThan(available * 0.9)
    await expect(sheet).toBeInViewport({ ratio: 1 })
    await expect(
      page.getByRole('button', { name: 'Reveal meaning' }),
    ).toBeInViewport({ ratio: 1 })
  }
})

test('fits all six 44px reader controls on one row at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto(
    'iframe.html?id=prototypes-quran-vocabulary-tracker-focused-reader--controls-open&viewMode=story',
  )
  const navigation = page.getByRole('navigation', { name: 'Page navigation' })
  await expect(
    navigation.getByRole('link', { name: 'Vocabulary' }),
  ).toBeVisible()
  await page.evaluate(() => document.fonts.ready)

  const targets = await navigation
    .locator('button, a')
    .evaluateAll((elements) =>
      elements.map((element) => {
        const { top, width, height, left, right } =
          element.getBoundingClientRect()

        return { top, width, height, left, right }
      }),
    )

  expect(targets).toHaveLength(6)
  expect(new Set(targets.map(({ top }) => top)).size).toBe(1)

  for (const target of targets) {
    expect(target.width).toBeGreaterThanOrEqual(44)
    expect(target.height).toBeGreaterThanOrEqual(44)
    expect(target.left).toBeGreaterThanOrEqual(0)
    expect(target.right).toBeLessThanOrEqual(320)
  }
})

test('keeps a 44px favourite target in view at 320px and toggles it with Space', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 600 })
  await page.goto(
    'iframe.html?id=controls-icon-button--quiet-toolbar&viewMode=story',
  )
  const favourite = page.getByRole('button', { name: 'Favourite' })
  await expect(favourite).toBeInViewport({ ratio: 1 })
  const target = await favourite.boundingBox()

  expect(target?.width).toBeGreaterThanOrEqual(44)
  expect(target?.height).toBeGreaterThanOrEqual(44)
  await expect(favourite).toHaveAttribute('aria-pressed', 'false')

  await favourite.press('Space')

  await expect(favourite).toHaveAttribute('aria-pressed', 'true')
  await expect(favourite).toBeFocused()
})

test('keeps Profile in view with the ledger’s font and colour at double text size', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 600 })
  await page.goto('iframe.html?id=prototype-page-menu--profile&viewMode=story')
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  const profile = page.getByRole('link', { name: 'Profile' })
  await expect(profile).toBeVisible()

  const ledger = await page
    .getByText('Hifz Revision Planner', { exact: true })
    .evaluate((el) => {
      const style = getComputedStyle(el)

      return { ink: style.color, typeface: style.fontFamily }
    })

  await expect(profile).toHaveCSS('color', ledger.ink)
  await expect(profile).toHaveCSS('font-family', ledger.typeface)
  await expect(profile).toBeInViewport({ ratio: 1 })
})

test('links from standalone Storybook to the Mushaf Reader', async ({
  page,
}) => {
  await page.goto('?path=/docs/prototypes-mushaf-reader--docs')
  const preview = page.frameLocator('iframe[title="storybook-preview-iframe"]')
  await expect(
    preview.getByRole('link', { name: 'Open prototype (new tab)' }).first(),
  ).toHaveAttribute(
    'href',
    'https://usmaanalii.github.io/personal-tools/mushaf-reader/',
  )
})

test('pairs the page typeface for transliteration with Source Serif 4 for the word meaning', async ({
  page,
}) => {
  // The portal boundary changes CSS inheritance; jsdom cannot resolve its rendered typeface.
  await page.goto(
    'iframe.html?id=themes-components-quran-verse-reading--stacked&viewMode=story',
  )

  const bodyTypeface = await page
    .getByRole('main')
    .evaluate((element) => getComputedStyle(element).fontFamily)

  const dialog = page.getByRole('dialog', { name: 'Word meaning' })
  const transliteration = dialog.getByText("bis'mi", { exact: true })
  const meaning = dialog.getByText('In (the) name', { exact: true })

  await page.getByRole('button', { name: 'بِسْمِ · 1:1:1' }).click()

  await expect(transliteration).toBeVisible()
  await expect(transliteration).toHaveCSS('font-family', bodyTypeface)
  await expect(meaning).toBeVisible()
  await expect(meaning).toHaveCSS('font-family', /^"Source Serif 4"(,|$)/)
})

for (const composition of ['stacked', 'parallel-translation']) {
  test(`arranges the ${composition} verse composition and stacks it without overflow on narrow canvases`, async ({
    page,
    expectNoAxeViolations,
  }) => {
    // Only the browser can measure the responsive composition and pointer targets.
    await page.setViewportSize({ width: 1000, height: 900 })
    await page.goto(
      `iframe.html?id=themes-components-quran-verse-reading--${composition}&viewMode=story`,
    )
    const word = page.getByRole('button', { name: 'بِسْمِ · 1:1:1' })
    const translation = page.getByText(
      'In the name of Allah—the Most Compassionate, Most Merciful.',
      { exact: true },
    )
    await expect(word).toBeVisible()
    const wordBox = await word.boundingBox()
    const translationBox = await translation.boundingBox()
    if (!wordBox || !translationBox)
      throw new Error('Expected rendered verse content')
    if (composition === 'stacked')
      expect(translationBox.y).toBeGreaterThanOrEqual(
        wordBox.y + wordBox.height,
      )
    else
      expect(translationBox.x + translationBox.width).toBeLessThanOrEqual(
        wordBox.x,
      )
    const target = await page
      .getByRole('button', { name: 'More verse actions', exact: true })
      .boundingBox()
    expect(target?.width).toBeGreaterThanOrEqual(44)
    expect(target?.height).toBeGreaterThanOrEqual(44)
    await page.setViewportSize({ width: 360, height: 800 })
    await expect(async () => {
      const narrowWord = await word.boundingBox()
      const narrowTranslation = await translation.boundingBox()
      if (!narrowWord || !narrowTranslation)
        throw new Error('Expected rendered verse content')
      expect(narrowTranslation.y).toBeGreaterThanOrEqual(
        narrowWord.y + narrowWord.height,
      )
    }).toPass()
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true)
    await expectNoAxeViolations()
  })
}

test('underlines the selected view in the accent colour of each theme', async ({
  page,
}) => {
  // Generated utilities must resolve each panel's semantic tokens in the browser.
  await page.goto(
    'iframe.html?id=foundations-semantic-themes--comparison&viewMode=story',
  )

  for (const name of ['Default light', 'Alternate slate']) {
    const panel = page.getByRole('region', { name })
    const control = panel.getByRole('button', {
      name: 'All chapters',
      pressed: true,
    })

    const accent = await panel
      .getByRole('button', { name: 'Audio coming soon' })
      .evaluate((button) => getComputedStyle(button).backgroundColor)

    await expect(control).toHaveCSS('text-decoration-line', 'underline')
    await expect(control).toHaveCSS('text-decoration-color', accent)
    await expect(control).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  }
})

test('shows the Learned Words screenshot and design choices at 320 CSS pixels', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto(
    'iframe.html?id=design-history-vocabulary-reading-and-learning--docs&viewMode=docs',
  )

  await page.getByRole('link', { name: 'Go to design decisions' }).click()

  const library = page.getByRole('region', {
    name: 'Learned Words',
    exact: true,
  })
  const screenshot = library.getByRole('img', {
    name: /Arabic roots on the right/,
  })
  await screenshot.scrollIntoViewIfNeeded()
  await expect
    .poll(() =>
      screenshot.evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0)
  await expect(
    library.getByText('Defer this decision', { exact: true }),
  ).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    )
    .toBe(true)
})

test('shows the audit table’s Dimension heading on one line at 320 CSS pixels', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto(
    'iframe.html?id=design-history-vocabulary-reading-and-learning--docs&viewMode=docs',
  )

  const heading = page.getByRole('columnheader', {
    name: 'Dimension',
    exact: true,
  })

  await expect(heading).toBeVisible()
  expect(
    await heading.evaluate((element) => {
      const text = document.createRange()
      text.selectNodeContents(element)

      return text.getClientRects().length
    }),
  ).toBe(1)
})

test('scrolls the audit table sideways by keyboard at 320 CSS pixels', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto(
    'iframe.html?id=design-history-vocabulary-reading-and-learning--docs&viewMode=docs',
  )
  const table = page.getByRole('figure', { name: 'Report table' }).filter({
    has: page.getByRole('columnheader', { name: 'Dimension', exact: true }),
  })

  await table.focus()
  await page.keyboard.press('ArrowRight')

  await expect
    .poll(() => table.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0)
})

test('keeps the current prompt and Reveal in view and restores keyboard focus on a narrow phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto(
    'iframe.html?id=quran-questions-recall--one-at-a-time&viewMode=story',
  )
  const cue = page.getByRole('button', { name: 'Recall 2:58' })

  await expect(cue).toBeVisible()
  await cue.press('Enter')
  const dialog = page.getByRole('dialog')
  const prompt = dialog.getByRole('button', {
    name: 'Question 2 · How does the command to eat begin?',
  })

  await expect(prompt).toBeInViewport({ ratio: 1 })
  await prompt.press('Enter')
  await expect(
    dialog.getByRole('heading', { name: 'How does the command to eat begin?' }),
  ).toBeInViewport({ ratio: 1 })
  const reveal = dialog.getByRole('button', { name: 'Reveal answer' })
  await expect(reveal).toBeInViewport({ ratio: 1 })
  await reveal.press('Enter')

  await expect(dialog.getByRole('button', { name: 'Try again' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(cue).toBeFocused()
})

test('returns focus to the older date in the expanded Mistake History story', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(
    'iframe.html?id=quran-questions-recall--mistake-history&viewMode=story',
  )
  const entry = page.getByRole('button', {
    name: /Open word.*1:3:2 on 20 Dec 2026/,
  })

  await entry.press('Enter')
  await page
    .getByRole('button', { name: 'Return to mistake history' })
    .press('Enter')

  await expect(entry).toBeFocused()
  await expect(entry).toBeInViewport({ ratio: 1 })
})

test('returns keyboard focus to the saved transition after a failed load and a narrow-screen review', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.route('**/qul-1405h/p310.json', (route) => route.abort(), {
    times: 1,
  })

  await page.goto(
    'iframe.html?id=quran-questions-recall--memorisation-map&viewMode=story',
  )

  const review = page.getByRole('button', { name: 'Review 19:65–66' })
  await review.press('Enter')

  await expect(page.getByRole('alert')).toBeVisible()
  await expect(review).toBeFocused()

  await page.keyboard.press('Enter')
  const reveal = page.getByRole('button', { name: 'Reveal next opening' })

  await expect(reveal).toBeFocused()
  await page.keyboard.press('Enter')

  for (const name of ['Try again', 'Recalled']) {
    await expect(page.getByRole('button', { name })).toBeInViewport({
      ratio: 1,
    })
  }

  await page.keyboard.press('Escape')

  await expect(review).toBeFocused()
})

test('places Previous on the left and Next on the right in match controls', async ({
  page,
}) => {
  await page.goto(
    'iframe.html?id=quran-questions-recall--occurrences&viewMode=story',
  )
  const previous = page.getByRole('button', { name: 'Previous match' })
  const next = page.getByRole('button', { name: 'Next match' })

  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 })

    const [rightEdge, leftEdge] = await Promise.all([
      previous.evaluate((button) => button.getBoundingClientRect().right),
      next.evaluate((button) => button.getBoundingClientRect().left),
    ])

    expect(rightEdge).toBeLessThan(leftEdge)
  }
})
