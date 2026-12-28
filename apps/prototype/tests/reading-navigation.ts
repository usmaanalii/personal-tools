import { expect, type Locator } from '@playwright/test'

export function getMushafWords(sheet: Locator) {
  return sheet.getByRole('button', { name: /\p{Script=Arabic}/u })
}

export async function expectNextOnLeft(next: Locator, previous: Locator) {
  await expect(next).toBeVisible()
  await expect(previous).toBeVisible()

  const [nextRight, previousLeft] = await Promise.all([
    next.evaluate((el) => el.getBoundingClientRect().right),
    previous.evaluate((el) => el.getBoundingClientRect().left),
  ])

  expect(
    nextRight,
    `${next} should be left of ${previous}`,
  ).toBeLessThanOrEqual(previousLeft)
}
