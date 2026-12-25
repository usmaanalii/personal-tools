import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('opens the homepage from the Supabase demo and returns through keyboard navigation', async ({
  page,
}) => {
  await page.goto('./supabase/')

  await expect(
    page.getByRole('heading', { name: 'Quran chapters from Supabase' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Quran chapters from Supabase' }),
  ).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Prototypes' })).toBeVisible()
  // Browser risk: the destination is reachable using native keyboard navigation.
  const navigation = page.getByRole('navigation', { name: 'Prototypes' })
  await navigation.getByRole('link', { name: /Qur’an data coverage/i }).focus()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: /Supabase API demo/i }),
  ).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/personal-tools\/supabase\/$/)
  await expect(
    page.getByRole('heading', { name: 'Quran chapters from Supabase' }),
  ).toBeVisible()
})
