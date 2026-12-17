import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('stays signed in after reload and returns to the guest view after Sign out', async ({
  page,
  browser,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  await expect(page.getByText('Signed in as reader@example.test')).toBeVisible()
  const origin = new URL(page.url()).origin
  expect(page.url()).toBe(`${origin}/#account`)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()

  const guest = await browser.newPage({ baseURL: origin })
  try {
    await guest.goto('/')
    await expect(
      guest.getByRole('button', { name: 'Sign in with Google' }),
    ).toBeVisible()
  } finally {
    await guest.close()
  }

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(
    page.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeVisible()
})

test('signs in from the email link and stays signed in after reload', async ({
  page,
  request,
}, testInfo) => {
  const address = `reader-${testInfo.project.name}@example.test`
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with email' }).click()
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
  await expect(page.getByText('Signed in as reader@example.test')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
})

test('returns focus after Escape and shows the guest view after confirmed account deletion', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  const open = page.getByRole('button', { name: 'Delete account' })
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
    await expect(page).toHaveURL(/\/#account$/)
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
  await expect(
    page.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeVisible()
})
