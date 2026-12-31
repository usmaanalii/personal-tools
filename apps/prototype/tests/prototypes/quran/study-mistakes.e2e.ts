import { expect, test } from '@playwright/test'
import { mockGoogleSignIn } from './sign-in-fixture'

test('shows the original page and highlighted word, then restores the dated entry and reading position', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'study-fixture',
  )
  await page.route(
    '**/rest/v1/prototype_quran_questions_recall__questions?**',
    (route) => route.fulfill({ json: [] }),
  )

  await page.goto('./quran-questions-recall/?page=1')
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  const readerHeading = page.getByRole('heading', {
    name: 'Page 1',
    exact: true,
  })
  await readerHeading.waitFor()
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('button', { name: 'Mistake history' }).click()
  await expect(
    page.getByRole('heading', { name: 'Mistake history' }),
  ).toBeFocused()
  await page.getByRole('button', { name: 'Log mistakes' }).click()

  const word = page
    .getByRole('region', { name: 'Page 1' })
    .getByRole('button', { name: 'ٱلرَّحِيمِ', exact: true })
    .last()

  for (const date of [/20 December 2026/, /21 December 2026/]) {
    await word.click()
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeInViewport({
      ratio: 1,
    })
    await page.getByRole('radio', { name: 'Forgotten word' }).check()
    await page.getByRole('button', { name: /^Date / }).click()
    const day = page.getByRole('button', { name: date })

    await expect(day).toBeInViewport({ ratio: 1 })
    await day.click()
    const save = page.getByRole('button', { name: 'Save mistake' })

    await expect(save).toBeInViewport({ ratio: 1 })
    await save.click()
  }

  await page.reload()
  await readerHeading.waitFor()
  const entry = page.getByRole('button', {
    name: /Open word.*1:3:2 on 20 Dec 2026/,
  })
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('button', { name: 'Mistake history' }).click()
  await page.getByRole('button', { name: /Forgotten word.*1:3:2/ }).click()
  await expect(entry).toBeInViewport({ ratio: 1 })
  await expect(
    page.getByRole('heading', { name: 'Mistake history' }),
  ).toBeInViewport({ ratio: 1 })

  const history = page.getByRole('complementary', { name: 'Mistake history' })
  const position = await history.evaluate((panel) => panel.scrollTop)
  const box = await entry.boundingBox()

  if (!box) throw new Error('The dated entry must be visible')

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)

  await expect(word).toBeFocused()
  await expect(word).toHaveAttribute('aria-pressed', 'true')
  await expect(word).toBeInViewport({ ratio: 1 })
  await expect(
    page.getByRole('button', { name: 'Page 1, jump to page' }),
  ).toBeInViewport({
    ratio: 1,
  })
  await expect(page.getByRole('region', { name: 'Page 1' })).toBeInViewport({
    ratio: 1,
  })

  const back = page.getByRole('button', { name: 'Return to mistake history' })
  await expect(back).toBeInViewport({ ratio: 1 })
  await back.click()

  await expect(entry).toBeFocused()
  await expect
    .poll(() => history.evaluate((panel) => panel.scrollTop))
    .toBe(position)
})
