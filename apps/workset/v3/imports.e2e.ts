import { expect, test, type Page } from '@playwright/test'

test.use({ serviceWorkers: 'block' })
test.skip(!process.env['WORKSET_REHEARSAL'], 'Requires the rehearsal build')

async function openHistory(page: Page, path = './?imports=pair') {
  await page.route('**/api/rehearsal', (route) =>
    route.fulfill({ json: { events: [], receipt: null } }),
  )

  await page.goto(path)
  await page.getByRole('button', { name: 'History', exact: true }).click()

  return page.getByRole('button', { name: /Review imported workouts/ })
}

async function openArchive(page: Page) {
  const review = await openHistory(page, './')
  await review.click()
  return page.getByRole('button', { name: 'Review next' })
}

test('the monthly archive opens the next of 58 reviews and expands one of five exercises at a time', async ({
  page,
}) => {
  const next = await openArchive(page)
  await expect(page.getByText('248 workouts · 58 to review')).toBeVisible()
  await expect(page.getByText('January 2025')).toBeVisible()

  await next.click()

  await expect(page.getByText('1 of 58', { exact: true })).toBeVisible()
  await expect(
    page.getByText('16 Jan 2025 · 5 exercises · 16 sets'),
  ).toBeVisible()
  await expect(page.getByText('50 kg × 8')).toHaveCount(2)
  await expect(page.getByText('50 kg × 7')).toBeVisible()
  await page.getByRole('button', { name: /Bench Press/ }).click()
  await expect(page.getByText('50 kg × 7')).toHaveCount(0)
  await expect(page.getByText('85 kg × 8')).toHaveCount(4)
})

const close = 'Tower 2 · Close neutral · Parallel handle'

async function chooseSetup(page: Page, label = close) {
  const next = await openArchive(page)
  await next.click()
  await page
    .getByRole('combobox', { name: 'Setup' })
    .selectOption({ label }, { timeout: 3000 })
}

test('choosing one match from an empty selection confirms one saved setup', async ({
  page,
}) => {
  await chooseSetup(page)
  await page.getByText('Review 48 matches').click()
  await page.getByRole('button', { name: 'Clear all' }).click()

  await page.getByText('9 Jan', { exact: true }).click()
  await page
    .getByRole('button', { name: 'Apply to 1 exercise', exact: true })
    .click()

  await expect(page.getByRole('status')).toHaveText('1 setup saved')
  await expect(page.getByText('248 workouts · 57 to review')).toBeVisible()
})

test('a collapsed month retains its selection count after a keyboard change', async ({
  page,
}) => {
  await chooseSetup(page)
  await page.getByText('Review 48 matches').click()
  const january = page.getByText('January 2025', { exact: true })
  const ninth = page.getByRole('checkbox', { name: /9 Jan 2025/ })

  await ninth.press('Space')
  await january.click()

  await expect(ninth).toBeHidden()
  await expect(page.getByText('2 of 3', { exact: true })).toBeVisible()
  await expect(page.getByText('47 of 48 selected')).toBeVisible()

  await january.click()

  await expect(ninth).not.toBeChecked()
  await expect(page.getByText('9 Jan', { exact: true })).toBeVisible()
})

test('a 48 exercise preview groups matches by month, saves only selected exercises and undoes the whole batch', async ({
  page,
}) => {
  await chooseSetup(page)
  await page.getByText('Review 48 matches').click()
  await expect(
    page.getByText('6 uncertain matches left for review'),
  ).toBeVisible()
  await expect(page.getByText(/December 2024/)).toHaveCount(1)
  await page.getByRole('button', { name: 'Clear all' }).click()
  await expect(page.getByRole('button', { name: 'Apply setup' })).toBeDisabled()
  await page.getByRole('button', { name: 'Select all' }).click()
  await page.getByRole('checkbox', { name: /9 Jan 2025/ }).uncheck()

  await page.getByRole('button', { name: 'Apply to 47 exercises' }).click()

  await expect(page.getByText('47 setups saved')).toBeVisible()
  await expect(page.getByText('248 workouts · 11 to review')).toBeVisible()
  await expect(
    page.getByRole('button', {
      name: 'Upper A 9 Jan · 5 exercises · 16 sets 1 to review',
      exact: true,
    }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('248 workouts · 58 to review')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'History' }).click()
  await expect(
    page.getByRole('button', { name: /Review imported workouts 58/ }),
  ).toBeVisible()
})

test('saving only this exercise shows a confirmation, keeps its other sets and can undo after changing the setup', async ({
  page,
}) => {
  await chooseSetup(page)
  await page
    .getByRole('button', { name: 'This exercise only' })
    .click({ timeout: 2500 })

  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await expect(page.getByText('50 kg × 8')).toHaveCount(2)
  await expect(page.getByText('Change')).toBeVisible()
  await page.getByRole('button', { name: '‹ Imports' }).click()
  await expect(page.getByText('248 workouts · 57 to review')).toBeVisible()
  await page
    .getByRole('button', { name: /Upper A.*16 Jan/ })
    .first()
    .click()
  await page
    .getByRole('combobox', { name: 'Setup' })
    .selectOption({ label: 'Tower 1 · Wide neutral' })
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.getByText('Undo').click()
  await expect(page.getByText('Parallel handle', { exact: true })).toBeVisible()
  await expect(page.getByText('Review 0 matches')).toHaveCount(0)
})

async function openWideMatches(page: Page) {
  await openArchive(page)
  await page.getByRole('button', { name: /Upper A.*15 Feb/ }).click()
  await page
    .getByRole('combobox', { name: 'Setup' })
    .selectOption({ label: 'Tower 2 · Wide neutral' })
  await page.getByText('Review 4 matches').click()
}

test('import review matches the approved grouped, saved, short and empty screens', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium' || process.platform !== 'darwin',
    'The reference uses macOS Chromium system type',
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await chooseSetup(page)
  await page.getByText('Review 48 matches').click()

  await page.getByText('9 Jan', { exact: true }).click()

  await expect(page).toHaveScreenshot([
    'import-review',
    'screens',
    'grouped.png',
  ])

  await page.getByRole('button', { name: 'Apply to 47 exercises' }).click()
  await expect(page.getByText('47 setups saved')).toBeVisible()

  await expect(page).toHaveScreenshot(['import-review', 'screens', 'saved.png'])

  await openWideMatches(page)

  await expect(page).toHaveScreenshot(['import-review', 'screens', 'short.png'])

  await page.getByRole('button', { name: 'Clear all' }).click()

  await expect(page).toHaveScreenshot(['import-review', 'screens', 'empty.png'])
})

test('four matching imports are listed individually and a stale batch cannot overwrite another tab', async ({
  page,
  context,
}) => {
  const other = await context.newPage()

  await openWideMatches(page)
  await openWideMatches(other)

  await expect(page.getByText('4 of 4 selected')).toBeVisible()
  await expect(page.getByText('15 Feb 2024', { exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(4)
  await other.getByText('15 Feb 2024', { exact: true }).click()
  await expect(other.getByText('3 of 4 selected')).toBeVisible()
  await other.getByText('Apply to 3 exercises').click()
  await expect(other.getByText('3 setups saved')).toBeVisible()
  await page.getByText('Apply to 4 exercises').click()
  await expect(page.getByRole('alert')).toContainText('Reload')
  await page.reload()
  await page.getByRole('button', { name: 'History' }).click()
  await expect(
    page.getByRole('button', { name: /Review imported workouts 55/ }),
  ).toBeVisible()
  await other.close()
})

test('a single setup confirmation clears after ten seconds without losing the saved setup', async ({
  page,
}) => {
  await page.clock.install()
  await chooseSetup(page, 'Tower 1 · Wide neutral')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()

  await page.clock.fastForward(10000)

  await expect(page.getByText('Saved', { exact: true })).toHaveCount(0, {
    timeout: 1000,
  })
  await expect(
    page
      .getByText('Tower 1 · Wide neutral', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible()
  await expect(page.getByText('Multi-grip bar', { exact: true })).toBeVisible()
})

test('the long archive keeps navigation in reach and shows the whole batch action above it on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const next = await openArchive(page)
  const nav = page.getByRole('navigation', { name: 'Workset' })
  await expect(nav).toBeInViewport({ ratio: 1, timeout: 1000 })
  await next.click()
  await page.getByRole('combobox').selectOption({ label: close })

  await page.getByText('Review 48 matches').click()

  await expect(
    page.getByText('Earlier in 2024', { exact: false }),
  ).toBeVisible()
  await expect(page.getByText('Parallel handle', { exact: true })).toBeVisible()
  const apply = page.getByRole('button', { name: 'Apply to 48 exercises' })
  await expect(apply).toBeInViewport({ ratio: 1 })
  await expect(nav).toBeInViewport({ ratio: 1 })
  const button = await apply.boundingBox()
  const tabs = await nav.boundingBox()

  if (!button || !tabs) throw new Error('Missing controls')

  expect(button.y + button.height).toBeLessThanOrEqual(tabs.y)
})

test('both bulk groups leave six uncertain workouts for individual review and completion survives reload', async ({
  page,
}) => {
  test.setTimeout(45000)
  await chooseSetup(page)
  const next = page.getByText('Review next')
  await page.getByText('Review 48 matches').click()
  await page.getByText('Apply to 48 exercises').click()
  await expect(page.getByText('248 workouts · 10 to review')).toBeVisible()
  await next.click()
  const setup = page.getByRole('combobox', { name: 'Setup' })
  await setup.selectOption({ label: 'Tower 2 · Wide neutral' })
  await page.getByText('Review 4 matches').click()
  await page.getByText('Apply to 4 exercises').click()
  await expect(page.getByText('248 workouts · 6 to review')).toBeVisible()

  for (let count = 6; count > 0; count--) {
    await next.click()
    await setup.selectOption({ label: close })
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
    await page.getByText('‹ Imports').click()
  }

  await expect(next).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: 'History' }).click()
  await expect(
    page.getByRole('button', { name: /Imported workouts All reviewed/ }),
  ).toBeVisible({ timeout: 1500 })
})

test('the selected attachment name is fully visible on a narrow phone', async ({
  page,
}) => {
  const review = await openHistory(page)
  await review.click()
  const label = 'Tower 2 · Close neutral · Parallel handle'

  await page.getByRole('combobox', { name: 'Setup' }).selectOption({ label })

  await expect(
    page
      .getByText('Tower 2 · Close neutral', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible()
  await expect(page.getByText('Change', { exact: true })).toBeVisible()
  const selected = page
    .getByText('Parallel handle', { exact: true })
    .filter({ visible: true })
  await expect(selected).toBeVisible()
  expect(
    await selected.evaluate(
      (node) => getComputedStyle(node.closest('label') ?? node).outlineStyle,
    ),
  ).toBe('none')
  await page.getByRole('button', { name: 'Undo' }).focus()
  await page.keyboard.press('Shift+Tab')
  expect(
    await selected.evaluate(
      (node) => getComputedStyle(node.closest('label') ?? node).outlineStyle,
    ),
  ).toBe('solid')
  expect(
    await selected.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320)
})

test('local import review shows device scope instead of the training sync status and restores it on return', async ({
  page,
}) => {
  const review = await openHistory(page)
  const synced = page.getByText('Synced', { exact: true })
  await expect(synced).toBeVisible()

  await review.click()

  await expect(synced).toBeHidden()
  await expect(page.getByText('Imports · This device only')).toBeVisible()
  await page.getByText('‹ History').click()
  await expect(synced).toBeVisible()
})

test('History opens the first of two imports and reveals the matching original only on request', async ({
  page,
}) => {
  const review = await openHistory(page)
  await expect(review).toHaveAccessibleName('Review imported workouts 2')

  await review.click()

  await expect(
    page.getByRole('heading', { name: 'Lat Pulldown' }),
  ).toBeFocused()
  await expect(page.getByText('1 Jan 2025 · Workout #12')).toBeVisible()
  await expect(page.getByText('50 kg × 8')).toHaveCount(1)
  await expect(page.getByText('Exclude duplicate')).toHaveCount(0)

  await page.getByRole('button', { name: 'View original' }).click()

  await expect(page.getByText('Original · Workout #01')).toBeVisible()
  await expect(page.getByText('50 kg × 8')).toHaveCount(2)
  await expect(
    page.getByText('1 Jan 2025 · Tower 2 · Wide neutral'),
  ).toBeVisible()
})

test('a blocked device store shows a recovery message without hiding training history', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Unavailable', 'SecurityError')
      },
    })
  })

  await openHistory(page, './')

  await expect(page.getByRole('alert')).toContainText('Couldn’t open imports')
  await expect(page.getByText('R4 · Upper A')).toBeVisible()
})

test('the two close neutral attachments have distinct names and keyboard focus returns to Setup after Keep both', async ({
  page,
}) => {
  const review = await openHistory(page)
  await review.click()
  await page.getByText('View original').click()

  await page.getByRole('button', { name: 'Keep both' }).press('Enter')

  const setup = page.getByRole('combobox', { name: 'Setup' })
  await expect(setup).toBeFocused()
  await expect(
    setup.getByRole('option', {
      name: 'Tower 2 · Close neutral · Parallel handle',
    }),
  ).toHaveCount(1)
  await expect(
    setup.getByRole('option', {
      name: 'Tower 2 · Close neutral · Multi-grip bar',
    }),
  ).toHaveCount(1)
})

test('mapping first leaves the duplicate open until comparison and an exclusion can be reversed after completion', async ({
  page,
}) => {
  const review = await openHistory(page)
  await review.click()
  const setup = page.getByRole('combobox', { name: 'Setup' })

  await setup.selectOption({ label: 'Tower 2 · Wide neutral' })

  await expect(page.getByText('Setup saved')).toBeVisible()
  await expect(page.getByText('Possible duplicate')).toBeVisible()
  await page.getByText('View original').click()
  await page.getByText('Exclude duplicate').click()
  await expect(page.getByText('50 kg × 7')).toBeVisible()
  await setup.selectOption({ label: 'Tower 1 · Close neutral' })
  await expect(page.getByText('Setup saved')).toBeVisible()
  await page.getByText('‹ History').click()
  await page
    .getByRole('button', { name: 'Imported workouts All reviewed' })
    .click()
  await expect(page.getByText('Excluded duplicate')).toBeVisible()
  await page.getByText('View original').click()
  await page.getByText('Keep both').click()
  await expect(page.getByText('Excluded duplicate')).toHaveCount(0)
  await expect(setup.locator('option:checked')).toHaveText(
    'Tower 2 · Wide neutral',
  )
  await page.getByRole('button', { name: 'Today' }).click()
  await expect(page.getByRole('heading', { name: 'Upper A' })).toBeVisible()
  await expect(page.getByText('3 × 6–8 · 50 kg')).toBeVisible()
})

test('keeping both and selecting a setup saves it offline with Undo and preserves the original set after reload', async ({
  page,
}) => {
  const review = await openHistory(page)
  await review.click()
  await page.getByText('View original').click()
  await page.getByRole('button', { name: 'Keep both' }).click({ timeout: 2000 })
  const setup = page.getByRole('combobox', { name: 'Setup' })
  await page.context().setOffline(true)

  await setup.selectOption({ label: 'Tower 1 · Wide neutral' })

  await expect(page.getByText('Setup saved')).toBeVisible()
  await expect(page.getByText('50 kg × 8')).toBeVisible()
  await expect(page.getByText('Possible duplicate')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(setup).toHaveValue('')
  await setup.selectOption({ label: 'Tower 2 · Wide neutral' })
  await expect(page.getByText('Setup saved')).toBeVisible()
  await page.context().setOffline(false)
  await page.reload()
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await expect(review).toHaveAccessibleName('Review imported workouts 1')
  await review.click()
  await page.getByRole('button', { name: 'Previous workout' }).click()
  await expect(setup.locator('option:checked')).toHaveText(
    'Tower 2 · Wide neutral',
  )
  await expect(page.getByText('50 kg × 8')).toBeVisible()
})

test('excluding a duplicate advances to the second workout and keeps only that one pending after reload', async ({
  page,
}) => {
  const review = await openHistory(page)
  await review.click()
  await page.getByText('View original').click()

  await page
    .getByRole('button', { name: 'Exclude duplicate' })
    .click({ timeout: 2000 })

  await expect(page.getByText('2 Jan 2025 · Workout #13')).toBeVisible()
  await expect(page.getByText('50 kg × 7')).toBeVisible()
  await expect(page.getByText('View original')).toHaveCount(0)
  await expect(
    page.getByRole('group', { name: 'Workout 2 of 2' }),
  ).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await expect(review).toHaveAccessibleName('Review imported workouts 1')
  await review.click()
  await expect(page.getByText('2 Jan 2025 · Workout #13')).toBeVisible()
})
