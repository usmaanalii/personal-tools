import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mockQuranContent } from './content-fixture'
import { mockGoogleSignIn } from './sign-in-fixture'

test('restores vocabulary filters after reload and opens the saved word by keyboard', async ({
  page,
  baseURL,
}) => {
  await mockQuranContent(page)
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'library-fixture',
  )
  await page.route(
    '**/functions/v1/prototype-quran-vocabulary-tracker/v1/me/learned-words**',
    async (route) => {
      const request = route.request()
      const headers = { 'access-control-allow-origin': '*' }

      if (request.headers()['authorization'] !== 'Bearer access-fixture') {
        await route.fulfill({ status: 401, headers })
        return
      }

      const occurrence = '2:6:3'
      const params = new URL(request.url()).searchParams

      if (request.method() === 'GET' && params.get('sort') !== 'recent') {
        await route.fulfill({ status: 400, headers })
        return
      }

      if (request.method() === 'GET') {
        await route.fulfill({
          headers,
          json: {
            items: [
              {
                identityKey: 'كَفَرُواْ',
                occurrence,
                meaning: 'disbelieve',
                learnedAt: '2026-12-20T12:00:00Z',
                ...(params.get('group') === 'root' && {
                  group: {
                    key: 'root:كفر',
                    kind: 'root',
                    label: 'كفر',
                    total: 1,
                  },
                }),
              },
            ],
            totalLearned: 1,
            nextCursor: null,
            chapters: [2],
            hasUnavailableAnnotations: false,
          },
        })
        return
      }

      const body = request.postDataJSON()

      await route.fulfill({
        headers,
        json: {
          items: body.occurrences?.includes(occurrence)
            ? [{ occurrence, status: 'known' }]
            : [],
        },
      })
    },
  )

  await page.goto('quran-vocabulary-tracker/?page=19')
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('link', { name: 'Vocabulary' }).press('Enter')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  await expect(page.getByText('1 learned word')).toBeVisible()

  await page
    .getByRole('searchbox', { name: 'Search learned words' })
    .fill('DISBELIEVE')
  await expect(page).toHaveURL(/q=DISBELIEVE/)
  await page.getByRole('button', { name: 'By root' }).press('Enter')
  await expect(page).toHaveURL(/group=root/)

  const sortAndFilterToggle = page.getByText('Sort and filter (active)')
  await sortAndFilterToggle.press('Enter')
  const grammarMatchingSelect = page.getByRole('combobox', {
    name: 'Grammar matching',
  })
  await page.getByRole('textbox', { name: 'Arabic root' }).press('Tab')
  await expect(grammarMatchingSelect).toBeFocused()
  await grammarMatchingSelect.selectOption('qul')
  await expect(page).toHaveURL(/matching=qul/)
  await page.reload()
  await expect(
    page.getByRole('searchbox', { name: 'Search learned words' }),
  ).toHaveValue('DISBELIEVE')

  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await sortAndFilterToggle.press('Enter')
  await expect(grammarMatchingSelect).toHaveValue('qul')
  const origin = page.getByRole('list', { name: 'كفر' }).getByRole('link', {
    name: 'Original word at 2:6, page 3',
  })
  await expect(origin).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])

  await origin.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Word meaning' })).toBeVisible()
  await expect(page).toHaveURL(/page=3&view=word/)
  await page.goBack()
  await expect(origin).toBeVisible()

  await origin.press('Enter')
  await page.getByRole('button', { name: 'Next word' }).click()
  await expect(page.getByText('Word 4', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Close word details' }).click()
  await page.getByRole('link', { name: 'Back to Vocabulary' }).click()

  await expect(origin).toBeVisible()
  await expect(
    page.getByRole('searchbox', { name: 'Search learned words' }),
  ).toHaveValue('DISBELIEVE')

  await page.getByRole('link', { name: 'Read' }).press('Enter')
  await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()
})
