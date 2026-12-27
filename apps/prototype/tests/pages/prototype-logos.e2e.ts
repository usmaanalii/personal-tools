import { expect, type Locator, type Page, test } from '@playwright/test'
import { mockQuranContent } from '../prototypes/quran/content-fixture'

const tools = [
  'Mushaf Reader',
  'Mushaf Explorer',
  'Quran Translation & Grammar',
  'Quran Vocabulary Tracker',
  'Hifz Revision Planner',
  'Study Library',
  'Qur’an data coverage',
]

async function getLogoSource(container: Locator) {
  const logo = container.getByRole('presentation')

  await expect(logo).toBeVisible()

  return logo.evaluate(async (image: HTMLImageElement) => {
    await image.decode()

    return image.currentSrc
  })
}

test('shows distinct Quran logos with single-line titles at 390px and leaves Storybook unbranded', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)

  const sources = await Promise.all(
    tools.map(async (name) => {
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

  expect(new Set(sources).size).toBe(tools.length)
  await expect(
    page.getByRole('link', { name: 'Storybook' }).getByRole('presentation'),
  ).toHaveCount(0)
})

test('keeps the Quran Translation & Grammar logo and Chapters on one row at 320px', async ({
  page,
}) => {
  await mockQuranContent(page)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('./')
  const link = page.getByRole('link', { name: 'Quran Translation & Grammar' })
  const source = await getLogoSource(link)

  await link.click()

  const controls = page.getByRole('navigation', { name: 'Reader controls' })
  expect(await getLogoSource(controls)).toBe(source)
  await expectOnLogoRow(controls, 'Chapters')
})

async function expectOnLogoRow(container: Locator | Page, button: string) {
  const [logo, action] = await Promise.all([
    container.getByRole('presentation').boundingBox(),
    container.getByRole('button', { name: button, exact: true }).boundingBox(),
  ])

  if (!logo || !action) throw new Error(`Missing logo or ${button}`)

  expect(logo.y + logo.height / 2).toBeCloseTo(action.y + action.height / 2, 0)
}

test('keeps the homepage logo beside the Explorer, planner, library and coverage titles', async ({
  page,
}) => {
  for (const name of [
    'Mushaf Explorer',
    'Hifz Revision Planner',
    'Study Library',
    'Qur’an data coverage',
  ]) {
    await page.goto('./')
    const link = page.getByRole('link', { name })
    const source = await getLogoSource(link)

    await link.click()

    const title = page.getByRole('heading', { level: 1, name, exact: true })
    expect(await getLogoSource(title)).toBe(source)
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
    const logo = page.getByAltText('', { exact: true })
    await expect(logo).toBeHidden()

    await show.press('Enter')

    await expect(logo).toBeVisible()
    await expect(logo).toHaveJSProperty('currentSrc', source)
    await expectOnLogoRow(page, close)

    await page.getByRole('button', { name: close }).press('Enter')

    await expect(logo).toBeHidden()
  }
})
