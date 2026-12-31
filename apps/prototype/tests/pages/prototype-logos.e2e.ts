import { expect, type Locator, type Page, test } from '@playwright/test'
import { mockQuranContent } from '../prototypes/quran/content-fixture'

const tools = [
  'Mushaf Reader',
  'Quran.com Explorer',
  'QUL Explorer',
  'Quran Word Sources',
  'Quran Vocabulary Tracker',
  'Hifz Revision Planner',
  'Hifdh Companion',
  'Quran Questions & Recall',
  'Quran Word & Root Coverage',
]

async function getLogoSource(container: Locator) {
  const logo = container.getByRole('presentation')

  await expect(logo).toBeVisible()

  return logo.evaluate(async (image: HTMLImageElement) => {
    await image.decode()

    return image.currentSrc
  })
}

test('Prototype home and the Quran tools use their homepage logos as favicons and distinct 180px PNGs for the iPhone Home Screen', async ({
  page,
}) => {
  await page.goto('./')

  const heading = page.getByRole('heading', { level: 1, name: 'Prototypes' })
  const home = { url: page.url(), logo: await getLogoSource(heading) }
  const toolPages = await Promise.all(
    tools.map(async (name) => {
      const link = page.getByRole('link', { name })

      return {
        url: await link.evaluate((item: HTMLAnchorElement) => item.href),
        logo: await getLogoSource(link),
      }
    }),
  )

  const destinations = [home, ...toolPages]
  const icons = new Set<string>()

  for (const { url, logo } of destinations) {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    const favicon = page.locator('head link[rel="icon"]')
    const touch = page.locator('head link[rel="apple-touch-icon"]')

    await expect(favicon).toHaveCount(1)
    await expect(touch).toHaveAttribute('sizes', '180x180')

    const [actual, expected] = await favicon.evaluate(
      (icon: HTMLLinkElement, source) =>
        Promise.all(
          [icon.href, source].map(async (src) => (await fetch(src)).text()),
        ),
      logo,
    )

    const icon = await touch.evaluate(async (link: HTMLLinkElement) => {
      const blob = await (await fetch(link.href)).blob()
      const image = await createImageBitmap(blob)

      return {
        type: blob.type,
        width: image.width,
        height: image.height,
        src: link.href,
      }
    })

    expect(actual, url).toEqual(expected)
    expect(icon, url).toMatchObject({
      type: 'image/png',
      width: 180,
      height: 180,
    })
    icons.add(icon.src)
  }

  expect(icons.size).toBe(destinations.length)
})

test('shows distinct logos and single-line titles for Quran tools, the connection lab and developer resources at 390px', async ({
  page,
}) => {
  const cards = [
    ...tools,
    'Next.js connection lab',
    'Storybook',
    'API documentation',
  ]

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)

  const sources = await Promise.all(
    cards.map(async (name) => {
      const link = page.getByRole('link', { name })
      const lines = await link
        .getByText(name, { exact: true })
        .evaluate((title) => {
          const range = document.createRange()
          range.selectNodeContents(title)

          return range.getClientRects().length
        })

      expect(lines, name).toBe(1)

      return getLogoSource(link)
    }),
  )

  expect(new Set(sources).size).toBe(cards.length)
})

test('keeps the Quran Word Sources logo and Page menu on one row at 320px', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('./')
  const link = page.getByRole('link', { name: 'Quran Word Sources' })
  const source = await getLogoSource(link)

  await link.click()

  const controls = page.getByRole('main').filter({
    has: page.getByRole('button', { name: 'Page menu', exact: true }),
  })

  expect(await getLogoSource(controls)).toBe(source)
  await expectOnLogoRow(controls, 'Page menu')
})

async function expectOnLogoRow(container: Locator | Page, button: string) {
  const [logo, action] = await Promise.all([
    container.getByRole('presentation').boundingBox(),
    container.getByRole('button', { name: button, exact: true }).boundingBox(),
  ])

  if (!logo || !action) throw new Error(`Missing logo or ${button}`)

  expect(logo.y + logo.height / 2).toBeCloseTo(action.y + action.height / 2, 0)
}

test('keeps logos beside the Explorer, planner, questions and coverage headings', async ({
  page,
}) => {
  for (const name of [
    'Quran.com Explorer',
    'QUL Explorer',
    'Hifz Revision Planner',
    'Quran Questions & Recall',
    'Quran Word & Root Coverage',
  ]) {
    await page.goto('./')
    const link = page.getByRole('link', { name })
    const source = await getLogoSource(link)

    await link.click()

    await expect(page).toHaveTitle(`${name} · Prototype`)
    const title = page.getByRole('heading', { level: 1, name, exact: true })
    expect(await getLogoSource(title)).toBe(source)
  }
})

test('Vocabulary, Search and Surahs keep the tracker logo and menu on one row at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('./')
  const tracker = page.getByRole('link', { name: 'Quran Vocabulary Tracker' })
  const source = await getLogoSource(tracker)
  const reader = await tracker.evaluate((link: HTMLAnchorElement) => link.href)

  for (const path of ['library/', 'search/', 'surahs/']) {
    await page.goto(new URL(path, reader).href)
    const header = page.getByRole('banner')

    await expect(header).toBeVisible()
    expect(await getLogoSource(header), path).toBe(source)
    await expectOnLogoRow(header, 'Page menu')
    await expect(
      header.getByRole('button', { name: 'Page menu' }),
    ).toBeInViewport({
      ratio: 1,
    })
  }
})

test('Mushaf Reader and Quran Vocabulary Tracker show their logo beside Close only while controls are open at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 })

  for (const [name, open, close] of [
    ['Mushaf Reader', 'Show page controls', 'Close page controls'],
    ['Quran Vocabulary Tracker', 'Show controls', 'Close reading controls'],
  ] as const) {
    await page.goto('./')
    const link = page.getByRole('link', { name })
    const source = await getLogoSource(link)

    await link.click()
    const show = page.getByRole('button', { name: open })
    await expect(show).toBeAttached()
    const logo = page.getByRole('presentation')
    await expect(logo).toBeHidden()

    await show.press('Enter')

    await expect(logo).toBeVisible()
    await expect(logo).toHaveJSProperty('currentSrc', source)
    await expectOnLogoRow(page, close)

    await page.getByRole('button', { name: close }).press('Enter')

    await expect(logo).toBeHidden()
  }
})
