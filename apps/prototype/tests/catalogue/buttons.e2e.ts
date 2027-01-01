import { expect, test } from '../infrastructure/accessibility'

test('keeps compact text actions at least 44px wide and tall with a lighter secondary label', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto(
    'iframe.html?id=quran-questions-recall--one-at-a-time&viewMode=story',
  )

  await page.getByRole('button', { name: 'Recall 2:58' }).press('Enter')

  const dialog = page.getByRole('dialog')
  const reveal = dialog.getByRole('button', { name: 'Reveal answer' })
  const both = dialog.getByRole('button', { name: 'Practise both' })
  const question = dialog.getByRole('button', { name: /^Question 1 ·/ })

  for (const action of [question, both, reveal]) {
    await expect(action).toBeInViewport({ ratio: 1 })
    const target = await action.boundingBox()

    expect(target?.width).toBeGreaterThanOrEqual(44)
    expect(target?.height).toBeGreaterThanOrEqual(44)
    await expect(action).toHaveCSS('font-size', '14px')
  }

  await expect(reveal).toHaveCSS('font-weight', '600')
  await expect(both).toHaveCSS('font-weight', '500')
  await expect(both).toHaveCSS('border-top-width', '0px')
})

test('gives both ratings the same tint and width while reading actions stay unboxed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto(
    'iframe.html?id=quran-questions-recall--one-at-a-time&viewMode=story',
  )

  await page.getByRole('button', { name: 'Recall 2:58' }).press('Enter')
  const dialog = page.getByRole('dialog')
  const reveal = dialog.getByRole('button', { name: 'Reveal answer' })
  const fill = (button: Element) => getComputedStyle(button).backgroundColor
  const primary = await reveal.evaluate(fill)

  await reveal.press('Enter')

  const again = dialog.getByRole('button', { name: 'Try again' })
  const recalled = dialog.getByRole('button', { name: 'Recalled' })
  const tint = await again.evaluate(fill)

  expect(tint).not.toBe('rgba(0, 0, 0, 0)')
  expect(tint).not.toBe(primary)
  await expect(recalled).toHaveCSS('background-color', tint)
  await expect(recalled).toHaveCSS(
    'width',
    await again.evaluate((button) => getComputedStyle(button).width),
  )

  for (const name of ['Read phrase', 'Study']) {
    const action = dialog.getByRole('button', { name, exact: true })

    await expect(action).toHaveCSS('border-top-width', '0px')
    await expect(action).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  }
})

test('moves the underline to the selected reading layout with the keyboard', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto(
    'iframe.html?id=prototypes-quran-vocabulary-tracker-focused-reader--reading-settings&viewMode=story',
  )

  const layout = page.getByRole('group', { name: 'Reading layout' })
  const strict = layout.getByRole('button', {
    name: 'Strict Mushaf',
    exact: true,
  })
  const adaptive = layout.getByRole('button', { name: 'Adaptive', exact: true })

  await strict.press('Enter')
  await expect(strict).toHaveCSS('text-decoration-line', 'underline')

  await adaptive.press('Space')

  await expect(adaptive).toBeFocused()
  await expect(adaptive).toHaveCSS('text-decoration-line', 'underline')
  await expect(strict).toHaveCSS('text-decoration-line', 'none')
})
