import { test, expect, type Page } from '@playwright/test'

test('offline trial review preserves an unchanged workout, allows a tweak and adds Bench only after confirmation', async ({
  page,
  context,
}) => {
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 3000 })
  const review = 'Review Bench Press · 75 kg × 8'
  await page.goto('./')
  await expect(page.getByText('Ready offline')).toBeVisible()
  await context.setOffline(true)
  await tap('Plan')
  await tap('Finish Base')
  await tap('Finish & enter freestyle')
  await tap('Start freestyle')
  await tap('Add exercise')
  await page.getByLabel('Exercise', { exact: true }).fill('Bench Press')
  await page.getByLabel('Station').selectOption({ label: 'Rack' })
  await page.getByLabel('Weight (kg)').fill('75')
  await page.getByLabel('Reps').fill('8')
  await tap('Log trial')
  await expect(page.getByText('Bench Press · Rack · 75 kg × 8')).toBeVisible()
  await page.reload()
  await tap('Save freestyle')
  await tap('Plan')
  await tap('Copy to new block')

  await tap(review)
  await tap('Decide later')
  await tap(review)
  await page.getByLabel('Destination').selectOption({ label: 'Lower A' })
  await tap('Keep workout unchanged')
  await expect(page.getByText('Rack · 100 kg')).toBeVisible()
  await tap(review)
  await page.getByLabel('Destination').selectOption({ label: 'Lower A' })
  await tap('Tweak Squat')
  await page.getByLabel('Starting weight (kg)').fill('95')
  await tap('Confirm start')
  await tap(review)
  await page.getByLabel('Destination').selectOption({ label: 'Lower A' })
  await tap('Add trial as a new exercise')
  await expect(page.getByLabel('Working sets')).toBeHidden()
  await expect(page.getByLabel('Starting weight (kg)')).toHaveValue('75')
  await expect(page.getByLabel('Progression rule')).toBeVisible()
  await expect(page.getByText(/0% off/)).toHaveCount(0)
  await tap('Confirm start')
  await tap('Save draft')
  await tap('Start Strength')
  await tap('Skip workout')
  await tap('Confirm skip')
  await expect(page.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await page.reload()

  await expect(page.getByText('3 × 6–8 · 95 kg')).toBeVisible()
  await expect(page.getByText('3 × 6–8 · 75 kg')).toBeVisible()
  await expect(page.getByText('Strength · Round 1 of 8')).toBeVisible()
  await tap('History')
  await expect(page.getByText('Bench Press · Rack · 75 kg × 8')).toBeVisible()
})

test('offline close before Continue restores one partial finish and the following workout', async ({
  page,
  context,
}) => {
  await page.goto('./')
  await expect(
    page.getByRole('main').getByText('Ready offline'),
  ).toBeInViewport({ ratio: 1 })
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await tap('Start workout')
  await tap('Bench Press')
  await expect(page.getByRole('heading', { name: 'Bench Press' })).toBeVisible()
  await tap('Log set 1')
  await expect(page.getByText('1 logged')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Bench Press' })).toBeVisible()
  await tap('Finish')
  await tap('Save & finish')
  await expect(
    page.getByRole('heading', { name: 'Upper A saved' }),
  ).toBeVisible()

  await page.close()
  const reopened = await context.newPage()
  await reopened.goto('./')

  await expect(reopened.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await reopened.getByRole('button', { name: 'History' }).click()
  await expect(
    reopened.getByRole('button', { name: 'R5 · Upper A · Partial' }),
  ).toHaveCount(1)
})

test('the active set and its log action fit together on a short phone after a drop', async ({
  page,
}) => {
  await page.goto('./')
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Drop on set 1')
  await tap('Log drop')

  await expect(page.getByText('Drop 1')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Log set 2' })).toBeInViewport({
    ratio: 1,
  })
})

test('the stacked preview opens the local sample without contacting a backend', async ({
  page,
  baseURL,
}) => {
  const external: string[] = []
  await page.route('**/*', (route) => {
    const url = route.request().url()

    if (url.startsWith(String(baseURL))) return route.continue()

    external.push(url)

    return route.abort()
  })

  await page.goto('./')

  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()
  await expect(page.getByText('Sample data · Local only')).toBeVisible()
  expect(external).toEqual([])
})

test('refresh reopens the planned targets without confirming any results', async ({
  page,
}) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Start workout' }).click()
  await expect(
    page.getByRole('heading', { name: 'Lat Pulldown' }),
  ).toBeVisible()

  await page.reload()

  await expect(page.getByText('0 logged')).toBeVisible()
  await expect(page.getByText('50 kg × 6–8', { exact: true })).toHaveCount(3)
})

test('reload after a one-set switch restores the original tower on the logged and following sets', async ({
  page,
}) => {
  await page.goto('./')
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Switch')
  await tap('Machine')
  await tap('Tower 1')
  await expect(page.getByLabel('Work kg', { exact: true })).toHaveValue('40')
  await expect(page.getByRole('button', { name: 'Continue' })).toBeInViewport({
    ratio: 1,
  })
  await tap('Continue')
  await tap('This set only')
  await expect(page.getByLabel('Weight in kg')).toHaveValue('40')

  await page.reload()

  const set = (number: number) =>
    page.getByRole('listitem', { name: `Set ${number}` })
  await expect(set(1)).toContainText('Tower 2')
  await expect(set(2)).toContainText('Tower 1')
  await expect(set(3)).toContainText('Tower 2')
  await tap('Log set 2')
  await expect(page.getByLabel('Weight in kg')).toHaveValue('50')
})

test('Finish stays at the top right after the last set and opens workout review', async ({
  page,
}) => {
  await page.goto('./')
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await tap('Start workout')
  await tap('Log set 1')
  const finish = page.getByRole('button', { name: 'Finish', exact: true })
  const initial = await finish.boundingBox()

  await tap('Log set 2')
  await tap('Log set 3')

  await expect(finish).toBeInViewport({ ratio: 1 })
  expect(await finish.boundingBox()).toEqual(initial)
  await finish.click()
  await expect(
    page.getByRole('heading', { name: 'Review workout' }),
  ).toBeVisible()
})

test('editing and adding sets keeps the note and action visible and retains collapsed options', async ({
  page,
}) => {
  await page.goto('./')
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await tap('Start workout')
  await tap('Log set 1')

  await tap('Edit set 1')

  const options = page.getByText('Set options', { exact: true })
  const side = page.getByRole('combobox', { name: 'Side', exact: true })
  await expect(side).toBeHidden()
  await expect(page.getByLabel('Set note')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Save set' })).toBeInViewport({
    ratio: 1,
  })
  await options.click()
  await side.selectOption('Left')
  await options.click()
  await tap('Save set')
  await tap('Edit set 1')
  await options.click()
  await expect(side).toHaveValue('Left')
  await tap('Cancel')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Additional set')
  await expect(side).toBeHidden()
  await expect(page.getByLabel('Set note')).toBeInViewport({ ratio: 1 })
  await expect(
    page.getByRole('button', { name: 'Log additional set' }),
  ).toBeInViewport({ ratio: 1 })
})

async function resizePhone(page: Page, height: number) {
  await page.setViewportSize({ width: 393, height })
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
}

test('the third set clears the bottom toolbar after warm-ups and stays visible in a reduced viewport', async ({
  page,
}) => {
  const toolbar = 84
  await page.setViewportSize({ width: 393, height: 780 })
  await page.goto('./')
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await tap('Settings')
  await page
    .getByRole('combobox', { name: 'Warm-ups' })
    .selectOption({ label: 'Use plan' })
  await tap('Save defaults')
  await tap('Start workout')
  await tap('Log warm-up 1')
  await tap('Log warm-up 2')
  await tap('Increase kg')
  await tap('Increase reps')
  await tap('Log set 1')
  await tap('Increase kg')
  await tap('Decrease reps')

  await tap('Log set 2')

  const log = page.getByRole('button', { name: 'Log set 3' })
  await expect(log).toBeVisible()
  const bottom = () =>
    log.evaluate((button) => button.getBoundingClientRect().bottom)
  await expect.poll(bottom).toBeLessThanOrEqual(780 - toolbar)
  const title = page.getByRole('heading', { name: 'Lat Pulldown' })
  const finish = page.getByRole('button', { name: 'Finish', exact: true })
  const headerBottom = await finish.evaluate(
    (button) => button.getBoundingClientRect().bottom,
  )

  expect(
    await title.evaluate((heading) => heading.getBoundingClientRect().top),
  ).toBeGreaterThanOrEqual(headerBottom)

  const reps = page.getByLabel('Reps', { exact: true })
  await reps.focus()
  await resizePhone(page, 600)
  await page.setViewportSize({ width: 393, height: 432 })
  await expect(log).toBeInViewport({ ratio: 1 })
  await expect(reps).toBeInViewport({ ratio: 1 })
  await log.click()
  await expect(page.getByText('3 logged')).toBeVisible()
})

test('toolbar resizing leaves the logger at the scroll position chosen by the lifter', async ({
  page,
}) => {
  await page.clock.install()
  await page.setViewportSize({ width: 393, height: 600 })
  await page.goto('./')
  await page.getByRole('button', { name: 'Start workout' }).click()
  await page.getByRole('button', { name: 'Log set 1' }).click()
  await expect(page.getByText('1 logged')).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 24))
  const position = () => page.evaluate(() => window.scrollY)
  expect(await position()).toBe(24)

  await resizePhone(page, 548)
  await page.clock.fastForward(500)

  expect(await position()).toBe(24)
})

test('logging a set preserves the current scroll position', async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 590 })
  await page.goto('./')
  await page.getByRole('button', { name: 'Start workout' }).click()
  const log = page.getByRole('button', { name: 'Log set 1' })
  await expect(log).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 24))
  await expect(log).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => window.scrollY)).toBe(24)

  await log.click()

  await expect(page.getByText('1 logged')).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(24)
})

test('scrolling back with the keyboard open survives further toolbar changes', async ({
  page,
}) => {
  await page.clock.install()
  await page.setViewportSize({ width: 393, height: 780 })
  await page.goto('./')
  await page.getByRole('button', { name: 'Start workout' }).click()
  const weight = page.getByLabel('Weight in kg')
  await weight.focus()
  await page.setViewportSize({ width: 393, height: 400 })
  await expect(page.getByRole('button', { name: 'Log set 1' })).toBeInViewport({
    ratio: 1,
  })

  await page.evaluate(() => window.scrollTo(0, 12))
  await resizePhone(page, 452)
  await page.clock.fastForward(500)

  await expect(weight).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(12)
})

test('a small toolbar change with reps focused leaves the page still until the keyboard covers Log set', async ({
  page,
}) => {
  await page.clock.install()
  await page.setViewportSize({ width: 393, height: 600 })
  await page.goto('./')
  await page.getByRole('button', { name: 'Start workout' }).click()
  await page.getByLabel('Reps', { exact: true }).focus()
  await page.evaluate(() => window.scrollTo(0, 0))

  await resizePhone(page, 520)
  await page.clock.fastForward(500)

  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await page.setViewportSize({ width: 393, height: 400 })
  await expect(page.getByRole('button', { name: 'Log set 1' })).toBeInViewport({
    ratio: 1,
  })
})

test('a swipe during keyboard opening cancels the pending scroll adjustment', async ({
  page,
}) => {
  await page.clock.install()
  await page.setViewportSize({ width: 393, height: 780 })
  await page.goto('./')
  await page.getByRole('button', { name: 'Start workout' }).click()
  await page.getByLabel('Weight in kg').focus()
  await resizePhone(page, 400)

  await page
    .getByRole('heading', { name: 'Lat Pulldown' })
    .evaluate((title) =>
      title.dispatchEvent(new Event('touchmove', { bubbles: true })),
    )
  await page.evaluate(() => window.scrollTo(0, 16))
  await page.clock.fastForward(500)

  expect(await page.evaluate(() => window.scrollY)).toBe(16)
})

async function saveUpper(page: Page) {
  await page.goto('./')
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  await expect(
    page.getByRole('heading', { name: 'Upper A saved' }),
  ).toBeVisible()
}

test('reopening before Continue shows Lower A and a single saved Upper A', async ({
  page,
}) => {
  await saveUpper(page)

  await page.reload()

  await expect(page.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await page.getByRole('button', { name: 'History' }).click()
  await expect(page.getByRole('button', { name: /R5 · Upper A/ })).toHaveCount(
    1,
  )
})

test('a stale tab keeps its correction for review alongside the saved revision after reload', async ({
  page,
  context,
}) => {
  await saveUpper(page)
  const other = await context.newPage()
  await other.goto('./')

  for (const tab of [page, other]) {
    await tab.getByRole('button', { name: 'History' }).click()
    await tab.getByRole('button', { name: /R5 · Upper A/ }).click()
    await tab.getByRole('button', { name: 'Lat Pulldown' }).click()
    await tab.getByRole('button', { name: 'Set 3' }).click()
    await tab.getByRole('button', { name: 'Decrease reps' }).click()
  }

  await page.getByRole('button', { name: 'Save & recalculate' }).click()
  await expect(page.getByText(/Revision 2 ·/)).toBeVisible()
  await other.getByRole('button', { name: 'Decrease reps' }).click()
  await other.getByRole('button', { name: 'Save & recalculate' }).click()

  await expect(other.getByRole('alert')).toContainText('another tab')
  await other.reload()
  await other.getByRole('button', { name: 'History' }).click()
  await expect(
    other.getByText(/For review · 50 kg × 8 \/ 8 \/ 6/),
  ).toBeVisible()
  await expect(
    other.getByRole('button', { name: /R5 · Upper A/ }),
  ).toHaveAccessibleDescription('Lat Pulldown · 50 kg × 8 / 8 / 7')
})

test('independent weights survive reload from the logger through the saved round', async ({
  page,
}) => {
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await page.goto('./')
  await tap('Lat Pulldown')
  await tap('Progression')
  await page.getByLabel('Progress sets').selectOption('Independently')
  await tap('Done')
  await tap('Today')
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Decrease reps')
  await tap('Log set 3')
  await expect(page.getByText('50 kg × 7', { exact: true })).toBeVisible()

  await page.reload()

  await expect(page.getByText('Round 6 · 52.5 / 52.5 / 50 kg')).toBeVisible({
    timeout: 2000,
  })
  await tap('Finish')
  await tap('Save & finish')
  await expect(
    page.getByRole('heading', { name: 'Upper A saved' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByText('Round 6 · Lat Pulldown · 52.5 / 52.5 / 50 kg'),
  ).toBeVisible()
})
