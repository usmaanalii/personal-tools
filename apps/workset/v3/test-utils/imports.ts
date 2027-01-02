import type { Page } from '@playwright/test'

export async function openHistory(page: Page, path = './?imports=pair') {
  await page.route('**/api/rehearsal', (route) =>
    route.fulfill({ json: { head: 0, events: [], receipt: null } }),
  )

  await page.goto(path)
  await page.getByRole('button', { name: 'History', exact: true }).click()

  return page.getByRole('button', { name: /Review imported workouts/ })
}
