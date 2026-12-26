import { expect, test } from '@playwright/test'
import { mockGoogleSignIn } from './sign-in-fixture'

test('restores the dated mistake button and its reading position after visiting the word', async ({
  page,
  baseURL,
}) => {
  await mockGoogleSignIn(page, new URL('quran/', baseURL).href, 'study-fixture')
  await page.route('**/rest/v1/prototype_study_questions?**', (route) =>
    route.fulfill({ json: [] }),
  )

  await page.goto('./study-library/?page=1')
  await page
    .getByRole('link', { name: 'Sign in to save private questions' })
    .click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  await page.getByRole('button', { name: 'Log mistakes' }).click()

  const word = page.getByRole('button', { name: /ٱلرَّحِيمِ/ }).last()
  const earlier = '2026-12-20'

  for (const date of [earlier, '2026-12-21']) {
    await word.click()
    await page.getByRole('radio', { name: 'Forgotten word' }).check()
    await page.getByLabel('Date', { exact: true }).fill(date)
    await page.getByRole('button', { name: 'Save mistake' }).click()
  }

  await page.reload()
  const entry = page.getByRole('button', {
    name: new RegExp(`Open word.*1:3:2 on ${earlier}`),
  })
  await page
    .getByRole('heading', { name: 'Page notes' })
    .scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, -80))
  await expect(entry).toBeInViewport({ ratio: 1 })

  const position = await page.evaluate(() => window.scrollY)
  const box = await entry.boundingBox()

  if (!box) throw new Error('The dated entry must be visible')

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(word).toBeFocused()
  await page.getByRole('button', { name: 'Return to mistake history' }).click()

  await expect(entry).toBeFocused()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(position)
})
