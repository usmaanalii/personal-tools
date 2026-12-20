import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('opens and refreshes Sign in from the toolbar without an inline Google button at home', async ({
  page,
}) => {
  await page.goto('/')

  await expect(
    page.getByRole('button', { name: 'Sign in with Google' }),
  ).toHaveCount(0)
  await page.getByRole('banner').getByRole('link', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/sign-in')
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Sign in' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Back to connection lab' }),
  ).toHaveAttribute('href', '/')
})

test('renews the Profile session on reload and restores the guest toolbar on sign-out', async ({
  page,
  browser,
}) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  await page.getByRole('link', { name: 'Profile' }).click()
  await expect(page).toHaveURL('/profile')
  const origin = new URL(page.url()).origin
  await page.context().clearCookies({ name: 'next-lab-access' })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible()
  await expect(page.getByText('Signed in as reader@example.test')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()

  const guest = await browser.newPage({ baseURL: origin })
  try {
    await guest.goto('/')
    await expect(guest.getByRole('link', { name: 'Sign in' })).toBeVisible()
  } finally {
    await guest.close()
  }

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
})

test('takes a guest to Sign in and returns to Profile after Google authentication', async ({
  page,
}) => {
  await page.goto('/profile')

  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()

  await expect(page).toHaveURL('/profile')
  await expect(page.getByText('Signed in as reader@example.test')).toBeVisible()
})

test('returns from the email link to Profile and stays signed in after reload', async ({
  page,
  request,
}, testInfo) => {
  const address = `reader-${testInfo.project.name}@example.test`
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Sign in with Google' }).press('Tab')
  const email = page.getByRole('textbox', { name: 'Email address' })
  await expect(email).toBeFocused()
  expect(
    (await new AxeBuilder({ page }).include('#account').analyze()).violations,
  ).toEqual([])
  await email.fill(address)
  await page.getByRole('button', { name: 'Send sign-in link' }).click()
  await expect(page.getByText(/if a link can be sent/i)).toBeVisible()

  const mailbox = new URL('http://127.0.0.1:54329/test/email-link')
  mailbox.searchParams.set('email', address)
  const message = await request.get(mailbox.href)
  expect(message.ok()).toBe(true)
  const { link } = await message.json()
  await page.goto(link)
  await expect(page).toHaveURL('/profile')
  await expect(page.getByText('Signed in as reader@example.test')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
})

test('returns deletion verification to Profile, restores focus on Escape and confirms deletion', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  await page.getByRole('link', { name: 'Profile' }).click()
  const open = page
    .getByRole('group', { name: 'Account deletion' })
    .getByRole('button', { name: 'Delete account' })
  await expect(open).toBeVisible()

  const dialog = page.getByRole('dialog', { name: 'Delete account' })

  async function verifyDeletionAndOpenDialog() {
    await open.click()
    const begin = page.waitForResponse(
      (response) =>
        response.url().endsWith('/auth/account-deletion') &&
        response.status() === 201,
    )
    await dialog.getByRole('button', { name: 'Send verification link' }).click()
    const { intent } = await (await begin).json()
    await page.goto(
      `/auth/account-deletion/callback?deletion_intent=${intent}&code=fixture-proof`,
    )
    await expect(page).toHaveURL('/profile')
    await expect(
      dialog.getByRole('button', { name: 'Permanently delete account' }),
    ).toBeVisible()
  }

  await verifyDeletionAndOpenDialog()
  expect(
    (await new AxeBuilder({ page }).include('[role="dialog"]').analyze())
      .violations,
  ).toEqual([])
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(open).toBeFocused()

  await verifyDeletionAndOpenDialog()
  await dialog
    .getByRole('button', { name: 'Permanently delete account' })
    .click()
  await expect(
    page.getByRole('status').filter({ hasText: 'Account deleted.' }),
  ).toBeFocused()
  await page.reload()
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
})
