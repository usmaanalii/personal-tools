import { test, expect, type Page } from '@playwright/test'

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
