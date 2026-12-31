import { expect, type Locator, test } from '@playwright/test'

async function getLineCountForLastTwoWords(locator: Locator) {
  return locator.evaluate(async (element) => {
    await document.fonts.ready
    const text = element.lastChild

    if (!(text instanceof Text)) throw new Error('Expected a text ending')

    const ending = text.data.match(/\S+\s+\S+\s*$/)

    if (ending?.index === undefined) throw new Error('Expected two words')

    const range = document.createRange()
    range.selectNodeContents(text)
    range.setStart(text, ending.index)

    return range.getClientRects().length
  })
}

test('keeps the last two words of the Prototypes introduction together on desktop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./')
  const introduction = page.getByText('Choose a page to explore.')

  const lines = await getLineCountForLastTwoWords(introduction)

  expect(lines).toBe(1)
})

for (const { route, width } of [
  { route: 'sign-in', width: 480 },
  { route: 'sign-in', width: 1440 },
  { route: 'profile', width: 1440 },
]) {
  test(`keeps the last two words of the guest introduction together at ${width}px via ${route}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`./${route}/`)
    const introduction = page.getByText('Use Google or request a sign-in link')

    const lines = await getLineCountForLastTwoWords(introduction)

    expect(lines).toBe(1)
  })
}

test('keeps the last two words of each coverage source notice together on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./quran-word-root-coverage/')
  const notices = [
    page.getByRole('link', { name: /Quranic Arabic Corpus/ }),
    page.getByRole('link', { name: /Lane’s Lexicon source notice/ }),
    page.getByRole('link', { name: /Mufradāt source notice/ }),
  ]

  const lines = await Promise.all(notices.map(getLineCountForLastTwoWords))

  expect(lines).toEqual([1, 1, 1])
})
