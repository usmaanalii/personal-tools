import { createHash } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { mockQuranContent } from './content-fixture'
import { mockGoogleSignIn } from './sign-in-fixture'

async function openReaderPageMenu(page: Page) {
  await expect(page.getByRole('textbox', { name: 'Arabic word' })).toBeVisible()
  await page.getByRole('button', { name: 'Page menu' }).click()
}

test('keeps the reader signed in after the Google redirect and reload', async ({
  page,
  baseURL,
}) => {
  await mockQuranContent(page)
  const reader = new URL('quran-translation-grammar/', baseURL).href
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
  await expect(page.getByRole('textbox', { name: 'Arabic word' })).toBeVisible()
})

test('returns focus to the page menu when Escape closes Dictionary flags', async ({
  page,
  baseURL,
}) => {
  const reader = new URL('quran-translation-grammar/', baseURL).href
  await mockQuranContent(page)
  await mockGoogleSignIn(page, reader, 'flags-fixture')
  await page.route('**/rest/v1/quran_reader_dictionary_flags*', (route) =>
    route.fulfill({ json: [] }),
  )

  await page.goto(reader)
  await openReaderPageMenu(page)
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  await openReaderPageMenu(page)
  await page.getByRole('button', { name: 'Review flags' }).press('Enter')
  const queue = page.getByRole('dialog', { name: 'Dictionary flags' })
  await expect(queue.getByText('No open flags.')).toBeVisible()
  await expect(queue.getByRole('button', { name: 'Close flags' })).toBeFocused()

  await page.keyboard.press('Tab')
  await expect(queue.getByRole('button', { name: 'Open (0)' })).toBeFocused()
  await page.keyboard.press('Escape')

  await expect(queue).toBeHidden()
  await expect(page.getByRole('button', { name: 'Page menu' })).toBeFocused()
})

test('opens and refreshes Profile after signing in from the vocabulary reader', async ({
  page,
  baseURL,
}) => {
  await mockQuranContent(page)
  const reader = new URL('quran-translation-grammar/', baseURL).href
  const vocabulary = new URL('quran-vocabulary-tracker/?page=19', baseURL).href

  await mockGoogleSignIn(page, reader, 'vocabulary-fixture')
  await page.goto(vocabulary)
  await page.getByRole('button', { name: 'Show controls' }).press('Enter')
  const readingLocation = page.url()
  await page.getByRole('link', { name: 'Sign in' }).click()

  await page.getByRole('button', { name: 'Sign in with Google' }).click()

  await expect(page).toHaveURL(readingLocation)
  await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()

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
  await expect(page.getByRole('textbox', { name: 'Arabic word' })).toBeVisible()
  await page.goto('./quran-word-root-coverage/')
  await page.getByRole('button', { name: 'Page menu' }).click()
  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('heading', { name: 'Quran Word & Root Coverage' }),
  ).toBeVisible()
})

test('fits a long account name on a narrow screen and restores the guest menu on sign-out', async ({
  page,
  baseURL,
}) => {
  const profile = new URL('profile/', baseURL)
  const email = `${'reader'.repeat(9)}@example.test`
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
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

for (const route of ['sign-in', 'profile']) {
  test(`uses pretty wrapping for the email guidance on ${route}`, async ({
    page,
  }) => {
    await page.goto(`${route}/`)

    await expect(
      page.getByText(/If you use the same verified address/),
    ).toHaveCSS('text-wrap-style', 'pretty')
  })
}

test('returns to the reader from an email link opened in the same browser', async ({
  page,
  baseURL,
}) => {
  await mockQuranContent(page)
  const reader = new URL('quran-translation-grammar/', baseURL).href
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

test('stays on Sign in after cancellation and returns to the same page after retry', async ({
  page,
  baseURL,
}) => {
  const callback = new URL('quran-translation-grammar/', baseURL)
  const reading = new URL('mushaf-reader/?page=19', baseURL)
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
  await expect(page.getByRole('region', { name: 'Page 19' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Profile' })).toHaveCount(0)
})

test('returns focus to Delete account when Escape cancels a verified deletion', async ({
  page,
  baseURL,
}) => {
  await mockQuranContent(page)
  const reader = new URL('quran-translation-grammar/', baseURL).href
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
