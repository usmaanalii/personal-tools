import { expect, test } from '@playwright/test'
import { openHistory } from './test-utils/imports.ts'

test.use({ serviceWorkers: 'block' })
test.skip(!process.env['WORKSET_REHEARSAL'], 'Requires the rehearsal build')

const close = 'Tower 2 · Close neutral · Parallel handle'

test('at double text size the exercise, match list and Apply action fit a narrow phone', async ({
  page,
}) => {
  const review = await openHistory(page, './?imports=multi')
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await review.click()
  await page.getByText('Review next').click()
  await page.getByRole('button', { name: /Cable Row/ }).click()
  await page.getByRole('combobox').selectOption({ label: close })

  await page.addStyleTag({ content: 'html { font-size: 200% }' })

  expect.soft(await overflow()).toBe(0)
  await page.getByText('Review 48 matches').click()
  expect(await overflow()).toBe(0)
  const apply = page.getByRole('button', { name: 'Apply to 48 exercises' })
  await apply.scrollIntoViewIfNeeded()
  await apply.click({ trial: true, timeout: 3000 })
})

test('Bench Press saves only the rack and leaves both cable exercises pending after reload', async ({
  page,
}) => {
  const review = await openHistory(page, './?imports=multi')
  const setup = page.getByRole('combobox', { name: 'Setup' })
  await review.click()
  await page.getByText('Review next').click()
  await page.getByRole('button', { name: /Bench Press/ }).click()

  await expect(setup.locator('option')).toHaveText([
    'Select',
    'Rack · Barbell · Total',
  ])
  await setup.selectOption({ label: 'Rack · Barbell · Total' })
  await page.getByText('This exercise only').click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await review.click()

  await expect(
    page.getByRole('button', { name: /Upper A 16 Jan .*2 to review/ }),
  ).toBeVisible()
  await page.getByText('Review next').click()
  await expect(setup).toHaveValue('')
  await page.getByRole('button', { name: /Bench Press/ }).click()
  await expect(setup).toHaveValue('Rack · Barbell · Total')
  await page.getByRole('button', { name: /Cable Row/ }).click()
  await expect(setup).toHaveValue('')
  await expect(setup.getByRole('option', { name: /Rack/ })).toHaveCount(0)
})

test('Cable Row batches exclude uncertain rows and Undo preserves the earlier Bench Press batch', async ({
  page,
}) => {
  const review = await openHistory(page, './?imports=multi')
  const setup = page.getByRole('combobox', { name: 'Setup' })
  const next = page.getByText('Review next')
  const bench = page.getByRole('button', { name: /Bench Press/ })
  const row = page.getByRole('button', { name: /Cable Row/ })
  await review.click()
  await next.click()
  await bench.click()
  await setup.selectOption({ label: 'Rack · Barbell · Total' })
  await page.getByText('Review 52 matches').click()
  await expect(
    page.getByRole('checkbox', { name: /16 Jan 2025 · Upper A · 4 sets/ }),
  ).toBeVisible()
  await page.getByText('Apply to 52 exercises').click()
  await next.click()
  await row.click()

  await setup.selectOption({ label: close })
  await page.getByText('Review 48 matches').click()

  await expect(page.getByText('‹ Cable Row')).toBeVisible()
  await expect(
    page.getByText('10 uncertain matches left for review'),
  ).toBeVisible()
  await page.getByText('Apply to 48 exercises').click()
  await expect(
    page.getByRole('button', { name: /Upper A 16 Jan .*1 to review/ }),
  ).toBeVisible()
  await page.getByText('Undo').click()
  await next.click()
  await expect(setup).toHaveValue('')
  await bench.click()
  await expect(setup).toHaveValue('Rack · Barbell · Total')
  await row.click()
  await expect(setup).toHaveValue('')
})

test('Squat bulk review leaves two uncertain lower workouts and all upper workouts untouched', async ({
  page,
}) => {
  const review = await openHistory(page, './?imports=multi')
  const setup = page.getByRole('combobox', { name: 'Setup' })
  await review.click()
  await page
    .getByRole('button', { name: /Lower A 14 Jan .*1 to review/ })
    .first()
    .click()

  await setup.selectOption({ label: 'Rack · Barbell · Total' })
  await page.getByText('Review 188 matches').click()

  await expect(page.getByText('‹ Squat')).toBeVisible()
  await expect(
    page.getByText('2 uncertain matches left for review'),
  ).toBeVisible()
  await page.getByText('Apply to 188 exercises').click()
  await expect(page.getByText('248 workouts · 60 to review')).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Upper A 16 Jan .*3 to review/ }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: /Lower A 14 Jan / })
    .first()
    .click()
  await expect(setup).toHaveValue('Rack · Barbell · Total')
  await page.getByRole('button', { name: /Leg Press/ }).click()
  await expect(setup).toHaveCount(0)
})
