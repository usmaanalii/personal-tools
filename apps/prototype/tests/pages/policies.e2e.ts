import { expect, test } from '../infrastructure/accessibility'

test('opens both public policies and reloads them under the Pages prefix', async ({
  page,
  expectNoAxeViolations,
}) => {
  test.skip(!process.env.VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE)

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await page.getByRole('link', { name: 'Privacy Policy' }).click()
  await expect(page).toHaveURL(/\/privacy\/$/)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Privacy Policy' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Page menu' }).click()
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Home' }),
  ).toBeVisible()
  await expectNoAxeViolations()

  await page.getByRole('link', { name: 'Terms of Use' }).click()
  await expect(page).toHaveURL(/\/terms\/$/)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Terms of Use' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Page menu' }).click()
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Home' }),
  ).toBeVisible()
  await expectNoAxeViolations()
})
