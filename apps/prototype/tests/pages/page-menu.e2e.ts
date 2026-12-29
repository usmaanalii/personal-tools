import { expect, test } from '@playwright/test'

test('centres the menu beside the home and Quran data headings', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })

  for (const route of ['.', 'quran-word-root-coverage']) {
    await page.goto(`./${route}/`)
    const menu = page.getByRole('button', { name: 'Page menu' })
    await expect(menu).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    const [title, trigger] = await Promise.all([
      page.getByRole('heading', { level: 1 }).boundingBox(),
      menu.boundingBox(),
    ])

    if (!title || !trigger) throw new Error('Missing title or menu')

    expect(trigger.height).toBeGreaterThanOrEqual(44)
    expect
      .soft(trigger.y + trigger.height / 2, route)
      .toBeCloseTo(title.y + title.height / 2, 0)
  }
})

test('anchors the wide menu under the Search Quran trigger', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('./quran-vocabulary-tracker/search/')
  const menu = page.getByRole('button', { name: 'Page menu' })
  const button = await menu.evaluate((el) => el.getBoundingClientRect())

  await menu.click()

  const panel = page.getByRole('dialog', { name: 'Menu' })
  const bounds = await panel.evaluate((el) => el.getBoundingClientRect())

  expect(bounds.right).toBeCloseTo(button.right, 0)
  expect(bounds.top).toBeGreaterThanOrEqual(button.bottom)
  expect(bounds.bottom).toBeLessThanOrEqual(720)
})

test('the wide study menu keeps text size and Done in view when reading settings expand', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 740 })
  await page.goto('./quran-questions-recall/?page=3')
  await page.getByRole('button', { name: 'Page menu' }).press('Enter')
  const menu = page.getByRole('dialog', { name: 'Menu' })

  await menu.getByRole('button', { name: /Reading settings/ }).press('Enter')
  await menu.getByRole('button', { name: 'Adaptive' }).press('Enter')

  await expect(menu.getByRole('slider', { name: 'Text size' })).toBeInViewport({
    ratio: 1,
  })
  await expect(menu.getByRole('button', { name: 'Done' })).toBeInViewport({
    ratio: 1,
  })
})

test('opens a full-width bottom sheet over the active ledger tab', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('./hifz-revision-planner/')
  const tab = page.getByRole('button', { name: 'Progression' })
  await tab.click()
  await page.evaluate(() => document.fonts.ready)
  const before = await tab.boundingBox()
  const menu = page.getByRole('button', { name: 'Page menu' })

  await menu.press('Enter')

  const sheet = page.getByRole('dialog', { name: 'Menu' })
  await expect(sheet).toBeVisible()
  expect(
    await sheet.evaluate((el) => el.getBoundingClientRect().toJSON()),
  ).toMatchObject({
    width: 320,
    bottom: 720,
  })
  const close = sheet.getByRole('button', { name: 'Close' })
  const home = sheet.getByRole('link', { name: 'Home' })
  expect((await home.boundingBox())?.width).toBeGreaterThan(260)
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(sheet.getByRole('link', { name: 'Sign in' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await expect(tab).toHaveAttribute('aria-current', 'page')
  expect(await tab.boundingBox()).toEqual(before)
})

test('fits the menu beside the first control or title on narrow pages', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 })

  for (const [route, first] of [
    [
      'hifz-revision-planner',
      page.getByRole('heading', { name: 'Hifz Revision Planner' }),
    ],
    [
      'quran-vocabulary-tracker/search',
      page.getByRole('link', { name: 'Back to reader' }),
    ],
    [
      'quran-vocabulary-tracker/surahs',
      page.getByRole('link', { name: 'Back to reader' }),
    ],
    [
      'quran-questions-recall',
      page.getByRole('heading', { name: 'Quran Questions & Recall' }),
    ],
    ['sign-in', page.getByRole('heading', { name: 'Sign in', exact: true })],
    ['.', page.getByRole('heading', { name: 'Prototypes' })],
    [
      'quran-word-root-coverage',
      page.getByRole('heading', { name: 'Quran Word & Root Coverage' }),
    ],
  ] as const) {
    await page.goto(`./${route}/`)
    await expect(first).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    const menu = page.getByRole('button', { name: 'Page menu' })
    const trigger = await menu.evaluate((el) =>
      el.getBoundingClientRect().toJSON(),
    )
    const row = await first.evaluate((el) =>
      el.getBoundingClientRect().toJSON(),
    )

    expect(trigger.bottom).toBeGreaterThan(row.top)
    expect(trigger.top).toBeLessThan(row.bottom)
    expect(trigger.left).toBeGreaterThanOrEqual(row.right)
    expect(trigger.right).toBeLessThanOrEqual(320)
  }
})
