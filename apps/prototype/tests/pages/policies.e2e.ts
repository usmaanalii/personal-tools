import { expect, test } from '../infrastructure/accessibility'

test('opens both public policies and reloads them under the Pages prefix', async ({
  page,
  expectNoAxeViolations,
}) => {
  test.skip(!process.env['VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE'])

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await page.getByRole('link', { name: 'Privacy Policy' }).click()
  await expect(page).toHaveURL(/\/privacy\/$/)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Privacy Policy' }),
  ).toBeVisible()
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
  await page.getByRole('button', { name: 'Page menu' }).click()
  await expect(
    page.getByRole('dialog').getByRole('link', { name: 'Home' }),
  ).toBeVisible()
  await expectNoAxeViolations()
})
