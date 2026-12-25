import { createHash } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { mockQuranContent } from './content-fixture'

async function openReaderPageMenu(page: Page) {
  await expect(
    page.getByRole('navigation', { name: 'Reader controls' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Page menu' }).click()
}

async function mockGoogleSignIn(
  page: Page,
  callback: string,
  code: string,
  email = 'reader@example.test',
) {
  const location = new URL(callback)
  location.searchParams.set('code', code)

  await page.route('**/auth/v1/authorize?**', (route) =>
    route.fulfill({ status: 302, headers: { location: location.href } }),
  )
  await page.route('**/auth/v1/token?grant_type=pkce', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {
        access_token: 'access-fixture',
        refresh_token: 'refresh-fixture',
        expires_in: 3600,
        user: {
          id: 'cde32903-8a24-4ade-9c2c-9c31cdee3a91',
          email,
        },
      },
    }),
  )
}

test('returns from Google sign-in to the static reader and restores the session on reload', async ({
  page,
  baseURL,
}) => {
  await mockQuranContent(page)
  const reader = new URL('quran/', baseURL).href
  let challenge: string | null = null
  await page.route('**/auth/v1/authorize?**', async (route) => {
    const params = new URL(route.request().url()).searchParams
    expect(params.get('provider')).toBe('google')
    expect(params.get('redirect_to')).toBe(reader)
    challenge = params.get('code_challenge')
    await route.fulfill({
      status: 302,
      headers: { location: `${reader}?code=browser-fixture` },
    })
  })
  await page.route('**/auth/v1/token?grant_type=pkce', async (route) => {
    const request = route.request()
    expect(request.postDataJSON()).toMatchObject({
      auth_code: 'browser-fixture',
    })
    const { code_verifier } = request.postDataJSON()
    expect(createHash('sha256').update(code_verifier).digest('base64url')).toBe(
      challenge,
    )
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {
        access_token: 'access-fixture',
        refresh_token: 'refresh-fixture',
        expires_in: 3600,
        user: {
          id: 'cde32903-8a24-4ade-9c2c-9c31cdee3a91',
          email: 'reader@example.test',
        },
      },
    })
  })

  await page.goto(reader)
  await openReaderPageMenu(page)
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page
    .getByRole('button', { name: 'Sign in with Google' })
    .press('Enter', { timeout: 5_000 })

  await expect(page).toHaveURL(reader)
  await openReaderPageMenu(page)
  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible()
  await page.reload()
  await openReaderPageMenu(page)
  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Verses' })).toBeVisible()
})

test('opens and refreshes Profile after signing in from the vocabulary reader', async ({
  page,
  baseURL,
}) => {
  await mockQuranContent(page)
  const reader = new URL('quran/', baseURL).href
  const vocabulary = new URL('quran-vocabulary/?page=19', baseURL).href

  await mockGoogleSignIn(page, reader, 'vocabulary-fixture')
  await page.goto(vocabulary)
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  const readingLocation = page.url()
  await page.getByRole('link', { name: 'Sign in' }).click()

  await page.getByRole('button', { name: 'Sign in with Google' }).click()

  await expect(page).toHaveURL(readingLocation)
  await expect(
    page.getByRole('region', { name: 'Mushaf page 19' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Profile' }).press('Enter')
  await expect(page).toHaveURL(/\/profile\//)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible()
  await expect(page.getByText('reader@example.test')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  await page.getByRole('link', { name: 'Return to reader' }).click()
  await expect(page).toHaveURL(readingLocation)
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  await page.getByRole('link', { name: 'Home', exact: true }).click()

  await page.getByRole('button', { name: 'Page menu' }).click()
  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('link', { name: /Mushaf Reader/ }).click()
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')

  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0)

  await page.goto(reader)
  await openReaderPageMenu(page)
  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('navigation', { name: 'Reader controls' }),
  ).toBeVisible()
  await page.goto('./quran-data-coverage/')
  await page.getByRole('button', { name: 'Page menu' }).click()
  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('heading', { name: 'Qur’an data coverage' }),
  ).toBeVisible()
})

test('renders a long Profile identity on a narrow screen and restores the guest toolbar on sign-out', async ({
  page,
  baseURL,
}) => {
  const profile = new URL('profile/', baseURL)
  const email = `${'reader'.repeat(9)}@example.test`
  await mockGoogleSignIn(
    page,
    new URL('quran/', baseURL).href,
    'profile-fixture',
    email,
  )
  await page.route('**/auth/v1/logout?scope=local', (route) =>
    route.fulfill({
      status: 204,
      headers: { 'access-control-allow-origin': '*' },
    }),
  )

  await page.goto(profile.href)

  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page).toHaveURL(/\/sign-in\//)
  await page.getByRole('button', { name: 'Sign in with Google' }).click()

  await expect(page).toHaveURL(profile.href)
  await page.setViewportSize({ width: 320, height: 700 })
  await expect(page.getByText(email)).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Home' }).click()

  await page.getByRole('button', { name: 'Page menu' }).click()
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Profile' })).toHaveCount(0)
})

test('returns from an email link to the static reader in the browser that requested it', async ({
  page,
  baseURL,
}) => {
  await mockQuranContent(page)
  const reader = new URL('quran/', baseURL).href
  let challenge: string | undefined
  await page.route('**/auth/v1/otp?**', async (route) => {
    expect(new URL(route.request().url()).searchParams.get('redirect_to')).toBe(
      reader,
    )
    const request = route.request().postDataJSON()
    challenge = request.code_challenge
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {},
    })
  })
  await page.route('**/auth/v1/token?grant_type=pkce', async (route) => {
    const { auth_code, code_verifier } = route.request().postDataJSON()
    expect(auth_code).toBe('email-fixture')
    expect(createHash('sha256').update(code_verifier).digest('base64url')).toBe(
      challenge,
    )
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {
        access_token: 'access-fixture',
        refresh_token: 'refresh-fixture',
        expires_in: 3600,
        user: {
          id: 'cde32903-8a24-4ade-9c2c-9c31cdee3a91',
          email: 'reader@example.test',
        },
      },
    })
  })

  await page.goto(reader)
  await openReaderPageMenu(page)
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).press('Tab')
  const email = page.getByRole('textbox', { name: 'Email address' })
  await expect(email).toBeFocused()
  expect(
    (
      await new AxeBuilder({ page })
        .include('[aria-label="Reader account"]')
        .analyze()
    ).violations,
  ).toEqual([])
  await email.fill('reader@example.test')
  await page.getByRole('button', { name: 'Send sign-in link' }).click()
  await expect(page.getByText(/if a link can be sent/i)).toBeVisible()
  await page.goto(`${reader}?code=email-fixture`)
  await expect(page).toHaveURL(reader)
  await openReaderPageMenu(page)
  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible()
})

test('stays on Sign in after cancellation and returns to the same Mushaf page after retry', async ({
  page,
  baseURL,
}) => {
  const callback = new URL('quran/', baseURL)
  const reading = new URL('mushaf/?page=19', baseURL)
  await mockQuranContent(page)
  await mockGoogleSignIn(page, callback.href, 'retry-fixture')
  callback.searchParams.set('error', 'access_denied')
  await page.route(
    '**/auth/v1/authorize?**',
    (route) =>
      route.fulfill({ status: 302, headers: { location: callback.href } }),
    { times: 1 },
  )

  await page.goto(reading.href)
  await page.getByRole('button', { name: 'Show page controls' }).press('Enter')
  await page.getByRole('link', { name: 'Sign in' }).press('Enter')
  await page.getByRole('button', { name: 'Sign in with Google' }).click()

  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByText('Sign-in was cancelled.')).toBeVisible()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()

  await expect(page).toHaveURL(reading.href)
  await expect(
    page.getByRole('region', { name: 'Mushaf page 19' }),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Profile' })).toHaveCount(0)
})

test('opens the deletion dialog from a static callback and restores keyboard focus on Escape', async ({
  page,
  baseURL,
}) => {
  await mockQuranContent(page)
  const reader = new URL('quran/', baseURL).href
  await mockGoogleSignIn(page, reader, 'sign-in-fixture')
  const actions: string[] = []
  const intent = 'fd9f47dd-9ae2-4e04-afbb-f15b3465c24b'
  await page.route(
    `**/functions/v1/account-deletion/v1/intents/${intent}/{verify,cancel}`,
    (route) => {
      const action = new URL(route.request().url()).pathname.endsWith('/verify')
        ? 'verify'
        : 'cancel'
      actions.push(action)
      return route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: { status: action === 'verify' ? 'verified' : 'cancelled' },
      })
    },
  )
  await page.goto(reader)
  await openReaderPageMenu(page)
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).press('Enter')
  await openReaderPageMenu(page)
  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible()

  await page.goto(`${reader}?deletion_intent=${intent}&code=proof-fixture`)
  const dialog = page.getByRole('dialog', { name: 'Delete account' })
  const cancel = dialog.getByRole('button', { name: 'Cancel' })
  const confirm = dialog.getByRole('button', {
    name: 'Permanently delete account',
  })
  await expect(cancel).toBeFocused()
  await expect(page).toHaveURL(reader)
  await expect(confirm).toBeInViewport()
  expect(
    (await new AxeBuilder({ page }).include('[role="dialog"]').analyze())
      .violations,
  ).toEqual([])

  await page.keyboard.press('Shift+Tab')
  await expect(confirm).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(
    page.getByRole('button', { name: 'Delete account' }),
  ).toBeFocused()
  await expect(page.getByText('reader@example.test')).toBeVisible()
  expect(actions).toEqual(['verify', 'cancel'])
})

test('restores root grouping and grammar matching selection after refresh and opens the saved word with the keyboard', async ({
  page,
  baseURL,
}) => {
  await mockQuranContent(page)
  await mockGoogleSignIn(
    page,
    new URL('quran/', baseURL).href,
    'library-fixture',
  )
  await page.route(
    '**/functions/v1/prototype-quran-vocabulary-learning/v1/me/learned-words**',
    async (route) => {
      const request = route.request()
      const headers = { 'access-control-allow-origin': '*' }

      if (request.headers()['authorization'] !== 'Bearer access-fixture') {
        await route.fulfill({ status: 401, headers })
        return
      }

      const occurrence = '2:6:3'
      if (request.method() === 'GET') {
        const params = new URL(request.url()).searchParams
        if (params.get('sort') !== 'recent') {
          await route.fulfill({ status: 400, headers })
          return
        }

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

  await page.goto('quran-vocabulary/?page=19')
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
  await page.getByRole('link', { name: 'Read' }).press('Enter')
  await expect(
    page.getByRole('region', { name: 'Mushaf page 19' }),
  ).toBeVisible()
})

test('shows entry into 1–1 in the 1 November cell after signing in on simulated 25 October', async ({
  page,
  baseURL,
}) => {
  const book = new URL('quran-hifz/', baseURL).href
  await page.clock.setFixedTime(new Date('2026-10-25T12:00:00'))
  await mockGoogleSignIn(page, new URL('quran/', baseURL).href, 'book-fixture')
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: {
        'Content-Range': '0-0/1',
        'Access-Control-Expose-Headers': 'Content-Range',
      },
      json: [
        {
          edition: 'qul-1421h',
          page: 2,
          first_aayah: [2, 1],
          last_aayah: [2, 5],
          start_date: '2026-10-25',
        },
      ],
    }),
  )

  await page.goto(book)
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  await page.getByRole('button', { name: 'Next week' }).click()

  const header = page.getByRole('columnheader', { name: '11-01' })
  const stage = page.getByRole('cell', { name: '1–1 begins · Rest' })
  await stage.scrollIntoViewIfNeeded()

  await expect(stage).toHaveJSProperty(
    'cellIndex',
    await header.evaluate((cell: HTMLTableCellElement) => cell.cellIndex),
  )
  await expect(stage).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Page 2' })).toBeInViewport()
})
