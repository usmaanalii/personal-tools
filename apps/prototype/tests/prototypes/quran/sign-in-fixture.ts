import type { Page } from '@playwright/test'

export async function mockGoogleSignIn(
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
  await page.route('**/auth/v1/user', (route) =>
    route.fulfill({
      json: {
        id: 'cde32903-8a24-4ade-9c2c-9c31cdee3a91',
        email,
        user_metadata: {},
      },
    }),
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
