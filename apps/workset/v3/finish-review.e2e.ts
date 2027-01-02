import { expect, test, type Page } from '@playwright/test'
import { z } from 'zod'
import { enqueue, getTraining, journalSchema } from './journal.ts'
import { buildRevision, startWorkout, upper } from './plan.ts'
import { getWorkout } from './rounds.ts'

// WebKit can bypass Playwright's mocked sync route when a worker controls the page.
test.use({ serviceWorkers: 'block' })

const requestSchema = z.strictObject({
  since: z.int().nonnegative(),
  request: journalSchema.shape.pending.removeDefault().element.optional(),
})

test('the dedicated QA package opens Upper A after a successful read away from loopback', async ({
  page,
}) => {
  test.skip(!process.env['WORKSET_QA_BUILD'], 'Needs the packaged QA client')
  await page.route('https://workset.example/**', (route) => {
    const path = new URL(route.request().url()).pathname

    if (path === '/api/rehearsal')
      return route.fulfill({ json: { head: 0, events: [], receipt: null } })

    return route.fulfill({
      path:
        process.env['WORKSET_QA_BUILD'] +
        (path === '/workset/' ? '/workset/index.html' : path),
    })
  })

  await page.goto('https://workset.example/workset/')

  await expect(page.getByRole('heading', { name: 'Upper A' })).toBeVisible()
  await expect(page.getByText('Synced', { exact: true })).toBeVisible()
})

test('a draft on the final page opens after the full journal syncs', async ({
  page,
}) => {
  test.skip(!process.env['WORKSET_REHEARSAL'], 'Requires the local rehearsal')
  const empty = journalSchema.parse({})
  const initial = getTraining(empty)
  const first = enqueue(empty, {
    ...initial,
    preferences: { ...initial.preferences, seconds: 60 },
  })
  const second = enqueue(first, {
    ...getTraining(first),
    draft: startWorkout(upper),
  })
  const events = second.pending

  await page.route('**/api/rehearsal', (route) => {
    const { since } = requestSchema.parse(route.request().postDataJSON())

    return route.fulfill({
      json: {
        head: events.length,
        events: events.slice(since, since + 1),
        receipt: null,
      },
    })
  })

  await page.goto('./')

  await expect(page.getByText('Synced')).toBeVisible()
  await expect(page.getByText('Log set 1')).toBeVisible()
})

test('a repeated journal page leaves sync pending without opening a partial draft', async ({
  page,
}) => {
  test.skip(!process.env['WORKSET_REHEARSAL'], 'Requires the local rehearsal')
  const empty = journalSchema.parse({})
  const queued = enqueue(empty, {
    ...getTraining(empty),
    draft: startWorkout(upper),
  })

  await page.route('**/api/rehearsal', (route) =>
    route.fulfill({ json: { head: 0, events: [], receipt: null } }),
  )
  await page.goto('./')
  await expect(page.getByText('Synced')).toBeVisible()
  await page.route('**/api/rehearsal', (route) =>
    route.fulfill({ json: { head: 2, events: queued.pending, receipt: null } }),
  )

  await page.reload()

  await expect(page.getByText('Pending sync')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()
  await expect(page.getByText('Log set 1')).toHaveCount(0)
})

test('a journal shorter than the saved history keeps the draft pending sync', async ({
  page,
}) => {
  test.skip(!process.env['WORKSET_REHEARSAL'], 'Requires the local rehearsal')
  const empty = journalSchema.parse({})
  const queued = enqueue(empty, {
    ...getTraining(empty),
    draft: startWorkout(upper),
  })

  await page.route('**/api/rehearsal', (route) =>
    route.fulfill({ json: { head: 1, events: queued.pending, receipt: null } }),
  )
  await page.goto('./')
  await expect(page.getByText('Synced')).toBeVisible()
  await page.route('**/api/rehearsal', (route) =>
    route.fulfill({ json: { head: 0, events: [], receipt: null } }),
  )

  await page.reload()

  await expect(page.getByText('Pending sync')).toBeVisible()
  await expect(page.getByText('Log set 1')).toBeVisible()
})

async function openReview(
  page: Page,
  prescription = upper.lift.prescription,
  scenario: 'finish' | 'skip' | 'both' = 'finish',
) {
  test.skip(
    !process.env['WORKSET_REHEARSAL'],
    'Requires the local rehearsal build',
  )
  const context = page.context()
  const empty = journalSchema.parse({})
  const draft = startWorkout(upper)
  const started = enqueue(empty, { ...getTraining(empty), draft })
  const saved = buildRevision({
    ...draft,
    plan: { ...draft.plan, lift: { ...draft.plan.lift, prescription } },
    results: [
      {
        target: 'pull-a',
        kg: 50,
        reps: 8,
        at: draft.started,
        equipment: upper.lift.equipment,
        drops: [],
      },
    ],
  })

  const skip = {
    id: upper.id,
    name: upper.name,
    round: upper.round,
    at: draft.started,
    date: '2027-01-02',
    zone: 'UTC',
  }
  const initial = getTraining(empty)
  const skipped = { ...initial, skips: [skip] }
  const lower = getWorkout(skipped, upper)
  const squat = buildRevision({
    ...startWorkout(lower),
    results: [
      {
        target: lower.lift.targets[0]?.id ?? '',
        kg: 100,
        reps: 8,
        at: draft.started,
        equipment: lower.lift.equipment,
        drops: [],
      },
    ],
  })
  const remote = enqueue(
    started,
    {
      finish: { ...initial, revisions: [saved] },
      skip: skipped,
      both: { ...skipped, revisions: [squat] },
    }[scenario],
  )
  const events = [...started.pending]

  await page.route('**/api/rehearsal', async (route) => {
    const { since, request } = requestSchema.parse(
      route.request().postDataJSON(),
    )

    if (request && since < events.length) return route.fulfill({ status: 409 })

    if (request) events.push(request)

    await route.fulfill({
      json: {
        head: events.length,
        events: events.slice(since),
        receipt: request ? events.length : null,
      },
    })
  })

  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()

  await page.goto('./')
  await expect(page.getByText('Log set 1')).toBeVisible()
  await context.setOffline(true)
  events.push(...remote.pending.slice(started.pending.length))
  await tap('Decrease reps')
  await tap('Log set 1')
  await tap('Finish')
  await tap('Save & finish')
  if (scenario === 'both') {
    await tap('Continue to Lower A')
    await tap('Skip workout')
    await tap('Confirm skip')
    await expect(page.getByRole('heading', { name: 'Upper B' })).toBeVisible()
  }
  await expect(page.getByText('Pending sync')).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText('Conflict · Check History')).toBeVisible()
  await tap('History')
  if (scenario === 'finish') await tap('Review Upper A')

  return tap
}

test('an unselected skip conflict saves seven reps inline and Undo restores both choices', async ({
  page,
}) => {
  const tap = await openReview(page, upper.lift.prescription, 'skip')
  const review = page.getByRole('button', { name: 'Review Upper A' })

  await expect(page.getByText('1 to review', { exact: true })).toBeVisible()
  await expect(
    page.getByText('Lat Pulldown · Skipped or 50 kg × 7'),
  ).toBeVisible()
  await review.click()
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Choose a result' }),
  ).toBeDisabled()
  await page.getByText('This device', { exact: true }).click()
  await tap('Keep 50 kg × 7')

  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await expect(
    page.getByText('Lat Pulldown · 50 kg × 7', { exact: true }),
  ).toBeVisible()
  await expect(review).toHaveCount(0)
  await expect(page.getByText('Synced', { exact: true })).toBeVisible()
  await tap('Undo')
  await review.click()
  await expect(
    page.getByRole('radio', { name: /Synced.*Skipped/ }),
  ).not.toBeChecked()
  await expect(
    page.getByRole('radio', { name: /This device.*50 kg × 7/ }),
  ).not.toBeChecked()
})

test('resolving one of two workouts leaves the other open for review and the device skip persists', async ({
  page,
}) => {
  const tap = await openReview(page, upper.lift.prescription, 'both')

  await expect(page.getByText('2 to review', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Base · Round 4' }),
  ).toBeVisible()
  await tap('Review Upper A')
  await page.getByRole('radio', { name: /This device/ }).check()
  await tap('Keep 50 kg × 7')
  await expect(page.getByText('1 to review', { exact: true })).toBeVisible()
  await tap('Review Lower A')
  await expect(
    page.getByRole('radio', { name: /Synced.*100 kg × 8/ }),
  ).toBeVisible()
  await page.getByRole('radio', { name: /This device.*Skipped/ }).check()
  await tap('Keep skipped')
  await expect(
    page.getByRole('status').filter({ hasText: /^Synced$/ }),
  ).toBeVisible()
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Upper B' })).toBeVisible()
  await tap('History')
  await expect(
    page.getByText('Lat Pulldown · 50 kg × 7', { exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Skipped', { exact: true })).toBeVisible()
  await expect(page.getByText(/to review/)).toHaveCount(0)
})

test('at double text size the review fits a narrow phone and the selected outcome is reachable', async ({
  page,
}) => {
  await openReview(page)

  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  await page.getByRole('radio', { name: /This device/ }).check()

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBe(0)
  await page
    .getByRole('button', { name: 'Keep 50 kg × 7' })
    .click({ trial: true })
})

test('a different prescription explains why only the synced finish can be kept', async ({
  page,
}) => {
  await openReview(page, 'pull-v2')

  await expect(
    page.getByText('Different prescriptions. Both copies are saved.'),
  ).toBeVisible()
  await expect(page.getByRole('radio', { name: /This device/ })).toHaveCount(0)
  await page.getByRole('radio', { name: /Synced/ }).check()
  await expect(
    page.getByRole('button', { name: 'Keep 50 kg × 8' }),
  ).toBeEnabled()
})

test('using this device replaces the synced eight reps with seven and leaves one session after reload', async ({
  page,
}) => {
  const tap = await openReview(page)

  await expect(
    page.getByRole('radio', { name: /Synced.*50 kg × 8/ }),
  ).toBeVisible()
  await page.getByRole('radio', { name: /This device.*50 kg × 7/ }).check()
  await tap('Keep 50 kg × 7')
  await expect(
    page.getByRole('status').filter({ hasText: /^Synced$/ }),
  ).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await tap('History')

  await expect(
    page.getByRole('button', { name: 'Review Upper A' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'R5 · Upper A · Partial' }),
  ).toHaveCount(1)
  await expect(
    page.getByText('Lat Pulldown · 50 kg × 7', { exact: true }),
  ).toBeVisible()
})

test('keeping synced by keyboard returns focus to History and preserves eight reps after reload', async ({
  page,
}) => {
  const tap = await openReview(page)
  await page.getByRole('radio', { name: /Synced/ }).press('Space')
  const keep = page.getByRole('button', { name: 'Keep 50 kg × 8' })

  await expect(keep).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320)
  await keep.press('Enter')

  await expect(page.getByRole('heading', { name: 'History' })).toBeFocused()
  await expect(page.getByText('Synced', { exact: true })).toBeVisible()
  await page.reload()
  await tap('History')
  await expect(
    page.getByRole('button', { name: 'Review Upper A' }),
  ).toHaveCount(0)
  await expect(
    page.getByText('Lat Pulldown · 50 kg × 8', { exact: true }),
  ).toBeVisible()
})
