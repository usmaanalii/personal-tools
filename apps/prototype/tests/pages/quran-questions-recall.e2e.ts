import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 } })

test('opens and reloads the Quran Questions & Recall page and a private question link on Pages', async ({
  page,
}) => {
  await page.goto('./mushaf-reader/?page=320')
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await page.getByRole('link', { name: 'Study this page' }).press('Enter')

  const mushaf = page.getByRole('region', { name: 'Page 320' })
  await expect(mushaf).toBeVisible()
  await page.reload()
  await expect(mushaf).toBeVisible()

  const questionId = '21700000-0000-4000-8000-000000000001'
  const detailUrl = new URL(`?question=${questionId}`, page.url())
  await page.goto(detailUrl.href)
  await page.reload()

  const signIn = page.getByRole('link', {
    name: 'Sign in to save private questions',
  })
  await expect(signIn).toBeVisible()
  const href = await signIn.getAttribute('href')
  const destination = new URL(href ?? '', page.url())
  expect(destination.searchParams.get('returnTo')).toBe(
    detailUrl.pathname + detailUrl.search,
  )
})
