import { expect, test } from '../infrastructure/accessibility'

for (const route of ['privacy', 'terms']) {
  test(`centres the ${route} text in a 36rem column with pretty wrapping on desktop`, async ({
    page,
  }) => {
    test.skip(!process.env['VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE'])

    const viewport = { width: 1440, height: 900 }
    await page.setViewportSize(viewport)

    await page.goto(`${route}/`)

    const paragraph = page.getByRole('paragraph').first()
    await expect(paragraph).toHaveCSS('text-wrap-style', 'pretty')
    const text = await paragraph.boundingBox()

    if (!text) throw new Error('Missing policy text')

    expect(text.width).toBe(36 * 16)
    expect(text.x).toBe((viewport.width - text.width) / 2)
  })
}

test('reloads both public policies with links to Quran Word Sources under the Pages prefix', async ({
  page,
  expectNoAxeViolations,
}) => {
  test.skip(!process.env['VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE'])

  await page.setViewportSize({ width: 390, height: 844 })
  const readerLink = page.getByRole('link', {
    name: 'Quran Word Sources',
    exact: true,
  })

  await page.goto('./')
  await page.getByRole('link', { name: 'Privacy Policy' }).click()
  await expect(page).toHaveURL(/\/privacy\/$/)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Privacy Policy' }),
  ).toBeVisible()
  await expect
    .soft(readerLink)
    .toHaveAttribute('href', '../quran-translation-grammar/')
  const title = await page
    .getByRole('heading', { name: 'Privacy Policy' })
    .boundingBox()
  const trigger = await page
    .getByRole('button', { name: 'Page menu' })
    .boundingBox()

  if (!title || !trigger) throw new Error('Missing policy controls')

  expect(trigger.y + trigger.height).toBeGreaterThan(title.y)
  expect(trigger.x).toBeGreaterThanOrEqual(title.x + title.width)
  await page.getByRole('button', { name: 'Page menu' }).click()
  await expect(
    page.getByRole('dialog').getByRole('link', { name: 'Home' }),
  ).toBeVisible()
  await expectNoAxeViolations()
  await page.getByRole('button', { name: 'Close' }).click()

  await page.getByRole('link', { name: 'Terms of Use' }).click()
  await expect(page).toHaveURL(/\/terms\/$/)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Terms of Use' }),
  ).toBeVisible()
  await expect(readerLink).toHaveAttribute(
    'href',
    '../quran-translation-grammar/',
  )
  await page.getByRole('button', { name: 'Page menu' }).click()
  await expect(
    page.getByRole('dialog').getByRole('link', { name: 'Home' }),
  ).toBeVisible()
  await expectNoAxeViolations()
})
