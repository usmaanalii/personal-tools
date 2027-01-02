import { expect, test } from '@playwright/test'

test('review restores Finish on Escape and shows staggered weights through to Progress', async ({
  page,
  browserName,
}) => {
  const pixels = browserName === 'chromium' && process.platform === 'darwin'
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  const tap = (name: string) => button(name).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2027-01-02T12:00:00Z'))
  await page.goto('./')
  await tap('Start workout')
  await tap('Decrease kg')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await expect(button('Finish')).toBeEnabled()
  await button('Finish').focus()
  await page.keyboard.press('Enter')
  const review = page.getByRole('dialog', { name: 'Review workout' })
  await expect(
    review.getByRole('heading', { name: /Review workout/ }),
  ).toBeFocused()

  await page.keyboard.press('Escape')

  await expect(button('Finish')).toBeFocused()
  await tap('Finish')
  await expect(button('Save & finish')).toBeInViewport({ ratio: 1 })

  if (pixels)
    await expect
      .soft(page)
      .toHaveScreenshot(['workout-review', 'screens', 'staggered.png'])

  await tap('Save & finish')
  await tap('Progress')

  await expect(
    page.getByRole('img', { name: 'Weight decreased by 2.5 kg' }),
  ).toBeVisible()
  if (pixels)
    await expect
      .soft(page)
      .toHaveScreenshot(['workout-review', 'screens', 'progress.png'])

  await page.setViewportSize({ width: 320, height: 640 })
  await page.addStyleTag({ content: 'html { font-size: 200% }' })

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320)
})

test('a heavier workout with fewer reps matches the paired arrow reference', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium' || process.platform !== 'darwin',
    'The reference uses macOS Chromium system type',
  )
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await tap('Start workout')
  for (const index of [1, 2, 3]) {
    await tap('Increase kg')
    await tap('Decrease reps')
    await tap(`Log set ${index}`)
  }
  await tap('Finish')
  await tap('All heavier sets')
  await tap('Keep the weight I used')
  await tap('Save & finish')

  await tap('Progress')

  await expect(page).toHaveScreenshot([
    'workout-review',
    'screens',
    'weight.png',
  ])
})
