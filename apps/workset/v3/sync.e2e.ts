import { test, expect, type Page } from '@playwright/test'
import { createServer } from 'node:http'
import { text } from 'node:stream/consumers'
import { rehearse } from './rehearsal/site.ts'
import { createSyncForwarder } from './rehearsal/validation.ts'
import { buildRevision, startWorkout, upper } from './plan.ts'

function tap(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true }).click()
}

function createSession(
  secret = 'synthetic-site',
  available = () => true,
  scenario: string = crypto.randomUUID(),
) {
  return async function connect(page: Page, site: boolean, dropFinish = false) {
    const token = process.env['REHEARSAL_TOKEN']
    const apikey = process.env['REHEARSAL_KEY']
    const validator = process.env['REHEARSAL_VALIDATOR']

    if (!token || !apikey || !validator)
      throw new Error('Missing synthetic credentials')

    const forwardSync = createSyncForwarder()
    let access = true

    const server = createServer(async (request, reply) => {
      const path = request.url ?? ''

      if (path.startsWith('/workset/')) {
        const file = await fetch('http://127.0.0.1:48176' + path, {
          redirect: 'error',
        })
        reply.writeHead(file.status, {
          'Content-Type': file.headers.get('Content-Type') ?? 'text/plain',
        })

        return reply.end(new Uint8Array(await file.arrayBuffer()))
      }

      if (
        path !== '/api/rehearsal' ||
        request.method !== 'POST' ||
        request.headers.origin !== origin
      )
        return reply.writeHead(403).end()

      const body = await text(request)

      if (!available()) return reply.writeHead(503).end()

      const key = access ? secret : 'invalid'
      const authorization = access ? `Bearer ${token}` : 'Bearer expired'
      const headers = site
        ? { apikey, 'X-Workset-Key': key }
        : { apikey, Authorization: authorization }
      const forward = () =>
        forwardSync(body, (payload) =>
          fetch('http://127.0.0.1:54321/rest/v1/rpc/workset_rehearse', {
            method: 'POST',
            headers: {
              ...headers,
              'Content-Type': 'application/json',
              'X-Workset-Rehearsal': scenario,
              'X-Workset-Validator': validator,
            },
            body: payload,
            redirect: 'error',
          }),
        )
      const owner = 'synthetic-owner'
      const incoming = new Request(origin + path, {
        method: 'POST',
        headers: {
          Origin: request.headers.origin,
          'oai-authenticated-user-id': owner,
        },
      })
      const response = await (site
        ? rehearse(incoming, owner, forward)
        : forward())

      if (dropFinish && response.ok && body.includes('"key":"workout:')) {
        dropFinish = false

        return reply.writeHead(502).end()
      }

      reply.writeHead(response.status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      })
      return reply.end(await response.text())
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    page.once('close', () => server.close())
    const address = server.address()

    if (!address || typeof address === 'string')
      throw new Error('No local port')

    const origin = 'http://127.0.0.1:' + address.port
    await page.goto(origin + '/workset/')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))

    return {
      expire() {
        access = false
      },
      renew() {
        access = true
      },
    }
  }
}

test('after rollback both fresh clients recover Upper A and both acknowledged skips', async ({
  page,
  browser,
}) => {
  test.skip(
    process.env['WORKSET_RESTORED'] !== '3',
    'Needs three restored receipts',
  )
  const connect = createSession('synthetic-site', () => true, 'default')
  const site = await browser.newPage()

  await connect(page, false)
  await connect(site, true)

  for (const client of [page, site]) {
    await expect(client.getByRole('heading', { name: 'Lower B' })).toBeVisible()
    await tap(client, 'History')
    await expect(client.getByText('Skipped', { exact: true })).toHaveCount(2)
    await expect(
      client.getByText('Lat Pulldown · 50 kg × 8 / 8 / 8', { exact: true }),
    ).toHaveCount(1)
  }

  await site.close()
})

test('both clients reopen restored Upper A and share an offline skip and a subsequent owner save', async ({
  page,
  browser,
}) => {
  test.skip(process.env['WORKSET_RESTORED'] !== '1', 'Needs a fresh restore')
  const connect = createSession('synthetic-site', () => true, 'default')
  const site = await browser.newPage()
  await connect(page, false)
  await connect(site, true)

  const restored = 'Lat Pulldown · 50 kg × 8 / 8 / 8'

  for (const client of [page, site]) {
    await expect(client.getByRole('heading', { name: 'Lower A' })).toBeVisible()
    await tap(client, 'History')
    await expect(client.getByText(restored, { exact: true })).toHaveCount(1)
    await tap(client, 'Today')
  }

  await site.context().setOffline(true)
  await tap(site, 'Skip workout')
  await tap(site, 'Confirm skip')
  await expect(site.getByRole('heading', { name: 'Upper B' })).toBeVisible()
  await site.reload()
  await expect(site.getByRole('heading', { name: 'Upper B' })).toBeVisible()
  await site.context().setOffline(false)
  await expect(site.getByText('Synced', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Upper B' })).toBeVisible()
  await tap(page, 'Skip workout')
  await tap(page, 'Confirm skip')
  await expect(page.getByRole('heading', { name: 'Lower B' })).toBeVisible()
  await expect(page.getByText('Synced', { exact: true })).toBeVisible()
  await site.reload()

  await expect(site.getByRole('heading', { name: 'Lower B' })).toBeVisible()
  await tap(site, 'History')
  await expect(site.getByText('Skipped', { exact: true })).toHaveCount(2)
  await expect(site.getByText(restored, { exact: true })).toHaveCount(1)
  await site.close()
})

async function submitFinish(page: Page, value: unknown) {
  const { origin } = new URL(page.url())
  const request = {
    id: crypto.randomUUID(),
    changes: [{ key: `workout:${upper.id}`, base: null, value }],
  }

  return page.request.post(origin + '/api/rehearsal', {
    headers: { Origin: origin },
    data: { since: 0, request },
  })
}

for (const profile of ['Auth', 'Site']) {
  test(`${profile} rejects a recalculated 100 kg prescription without consuming a receipt`, async ({
    page,
  }) => {
    test.skip(
      !process.env['REHEARSAL_TOKEN'],
      'Requires isolated local Supabase',
    )
    const connect = createSession()
    await connect(page, profile === 'Site')
    const targets = upper.lift.targets.map((row) => ({ ...row, kg: 100 }))
    const changed = { ...upper, lift: { ...upper.lift, targets } }

    const invalid = await submitFinish(
      page,
      buildRevision(startWorkout(changed)),
    )
    const valid = await submitFinish(page, buildRevision(startWorkout(upper)))

    expect(invalid.status()).toBe(400)
    expect(await valid.json()).toMatchObject({ head: 1, receipt: 1 })
  })
}

test('Auth rejects a false completion and accepts the original partial workout', async ({
  page,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const connect = createSession()
  await connect(page, false)
  const finish = buildRevision(startWorkout(upper))

  const invalid = await submitFinish(page, { ...finish, status: 'complete' })
  const valid = await submitFinish(page, finish)

  expect(invalid.status()).toBe(400)
  expect(valid.status()).toBe(200)
  expect(await valid.json()).toMatchObject({ head: 1, receipt: 1 })
})

test('Site rejects an altered recommendation without recording a workout', async ({
  page,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const connect = createSession()
  await connect(page, true)
  const finish = buildRevision(startWorkout(upper))
  const { recommendation } = finish
  const targets = recommendation.targets.map((row) => ({ ...row, kg: 100 }))

  const invalid = await submitFinish(page, {
    ...finish,
    recommendation: { ...recommendation, targets },
  })
  const valid = await submitFinish(page, finish)

  expect(invalid.status()).toBe(400)
  expect(await valid.json()).toMatchObject({ head: 1, receipt: 1 })
})

test('a fresh profile stays locked during an outage until the first verified read', async ({
  page,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  let available = false
  const connect = createSession('synthetic-site', () => available)

  await connect(page, false)

  await expect(page.getByText('Access denied')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start workout' })).toHaveCount(
    0,
  )
  available = true
  await page.reload()
  await expect(page.getByText('Synced', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()
})

test('a rejected Site credential keeps training locked across an offline reload', async ({
  page,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const connect = createSession('invalid')

  await connect(page, true)

  await expect(page.getByText('Access denied')).toBeVisible()
  await page.context().setOffline(true)
  await page.reload()

  await expect(page.getByText('Access denied')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start workout' })).toHaveCount(
    0,
  )
})

test('an expired Auth session keeps its queued workout hidden during an outage', async ({
  page,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  let available = true
  const connect = createSession('synthetic-site', () => available)
  const session = await connect(page, false)
  await expect(page.getByText('Synced')).toBeVisible()
  session.expire()
  await tap(page, 'Start workout')
  await expect(page.getByText('Access denied')).toBeVisible()

  available = false
  await page.reload()

  await expect(page.getByText('Access denied')).toBeVisible()
  await expect(page.getByText('Log set 1')).toHaveCount(0)
})

test('renewed Auth reads before sending the queued draft and restores offline access', async ({
  page,
  browser,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const connect = createSession()
  const session = await connect(page, false)
  await expect(page.getByText('Synced')).toBeVisible()
  session.expire()
  await tap(page, 'Start workout')
  await expect(page.getByText('Access denied')).toBeVisible()

  session.renew()
  const first = page.waitForRequest('**/api/rehearsal')
  await page.reload()

  expect((await first).postDataJSON()).toEqual({ since: 0 })
  await expect(page.getByText('Synced')).toBeVisible()
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByText('Log set 1')).toBeVisible()

  const site = await browser.newPage()
  await connect(site, true)
  await expect(site.getByText('Log set 1')).toBeVisible()
  await site.close()
})

test('renewed Site access reopens the queued workout on reconnect', async ({
  page,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const connect = createSession()
  const session = await connect(page, true)
  await expect(page.getByText('Synced')).toBeVisible()
  session.expire()
  await tap(page, 'Start workout')
  await expect(page.getByText('Access denied')).toBeVisible()
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByText('Access denied')).toBeVisible()

  session.renew()
  await page.context().setOffline(false)

  await expect(page.getByText('Synced')).toBeVisible()
  await expect(page.getByText('Log set 1')).toBeVisible()
  await expect(page.getByText('Access denied')).toHaveCount(0)
})

test('access denial hides the workout in a second open tab', async ({
  page,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const connect = createSession()
  const session = await connect(page, false)
  const other = await page.context().newPage()
  await other.goto(page.url())
  await expect(other.getByText('Synced')).toBeVisible()

  session.expire()
  await tap(page, 'Start workout')

  await expect(page.getByText('Access denied')).toBeVisible()
  await expect(other.getByText('Access denied')).toBeVisible()
  await expect(other.getByText('Upper A')).toHaveCount(0)
})

test('Site starts at the adjusted 55 kg after the owner saves a 52.5 kg setup', async ({
  page,
  browser,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const site = await browser.newPage()
  const connect = createSession()
  await connect(page, false)
  await expect(page.getByText('Synced')).toBeVisible()
  await tap(page, 'Plan')
  await tap(page, 'Base')
  await tap(page, 'Upper A')
  await tap(page, 'Lat Pulldown')
  await tap(page, 'Setup')
  await tap(page, 'Increase kg')
  await tap(page, 'Use setup')
  await tap(page, 'Today')
  await tap(page, 'Adjust once')
  await tap(page, 'Increase kg')
  await tap(page, 'Resume 52.5 kg')
  await tap(page, 'Save adjustment')
  await expect(page.getByText('Synced')).toBeVisible()

  await connect(site, true)
  await expect(site.getByText(/55 kg · Once/)).toBeVisible()
  await tap(site, 'Start workout')

  await expect(site.getByLabel('Weight in kg')).toHaveValue('55')
  await expect(site.getByText('Synced')).toBeVisible()
  await site.close()
})

test('two profiles resume the original rest and share one offline finish and the next defaults', async ({
  page,
  browser,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const site = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const connect = createSession()

  await connect(page, false)
  await expect(page.getByText('Synced')).toBeVisible()
  await tap(page, 'Settings')
  await page.getByLabel('Warm-ups').selectOption('Use plan')
  await tap(page, 'Save defaults')
  await tap(page, 'Start workout')
  await tap(page, 'Log warm-up 1')
  await tap(page, 'Log warm-up 2')
  await tap(page, 'Log set 1')
  await expect(page.getByText('1 logged')).toBeVisible()
  await expect(page.getByText('Synced')).toBeVisible()

  await connect(site, true)

  await expect(site.getByText('1 logged')).toBeVisible()
  await expect(site.getByText('Rest · 120 seconds')).toBeVisible()
  await tap(site, 'Resume later')
  await tap(site, 'Settings')
  await site.getByLabel('Warm-ups').selectOption('Off')
  await site.getByLabel('Rest timer').selectOption('Custom')
  await site.getByLabel('Seconds').fill('90')
  await tap(site, 'Save defaults')
  await tap(site, 'Resume workout')
  await expect(site.getByText('Rest · 120 seconds')).toBeVisible()
  await expect(site.getByText('End rest')).toBeVisible()
  await expect(site.getByText('Synced')).toBeVisible()
  await site.context().setOffline(true)
  await tap(site, 'Finish')
  await tap(site, 'Save & finish')
  await expect(site.getByText('Pending sync')).toBeVisible()
  await site.reload()
  await expect(site.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await site.context().setOffline(false)
  await expect(site.getByText('Synced')).toBeVisible()
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await tap(page, 'Start workout')
  await expect(page.getByText('Rest · 90 seconds')).toBeVisible()
  await expect(page.getByText('Log set 1')).toBeVisible()
  await site.close()
})

test('retrying after a lost acknowledgement restores one partial finish on a fresh device', async ({
  page,
  browser,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const connect = createSession()
  await connect(page, false, true)
  await tap(page, 'Start workout')
  await tap(page, 'Log set 1')
  await expect(page.getByText('Synced')).toBeVisible()
  await tap(page, 'Finish')
  const failed = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/rehearsal') && response.status() === 502,
  )
  await tap(page, 'Save & finish')
  await failed
  await expect(page.getByText('Pending sync')).toBeVisible()

  await page.reload()

  await expect(page.getByText('Synced')).toBeVisible()
  const other = await browser.newPage()
  await connect(other, true)
  await expect(other.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await tap(other, 'History')
  await expect(
    other.getByRole('button', { name: 'R5 · Upper A · Partial' }),
  ).toHaveCount(1)
  await other.close()
})

test('resolving divergent finishes leaves both profiles with one seven-rep session and Lower A next', async ({
  page,
  browser,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const site = await browser.newPage()
  const connect = createSession()
  await connect(page, false)
  await tap(page, 'Start workout')
  await expect(page.getByText('Log set 1')).toBeVisible()
  await expect(page.getByText('Synced')).toBeVisible()
  await connect(site, true)
  await expect(site.getByText('Log set 1')).toBeVisible()
  await Promise.all([
    page.context().setOffline(true),
    site.context().setOffline(true),
  ])
  await tap(site, 'Decrease reps')

  for (const profile of [page, site]) {
    await tap(profile, 'Log set 1')
    await tap(profile, 'Finish')
    await tap(profile, 'Save & finish')
    await expect(profile.getByText('Pending sync')).toBeVisible()
  }

  const [first, second] = process.env['SITE_FIRST']
    ? [site, page]
    : [page, site]
  await first.context().setOffline(false)
  await expect(first.getByText('Synced')).toBeVisible()
  await second.context().setOffline(false)

  await expect(second.getByText('Conflict · Check History')).toBeVisible()
  await expect(second.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await tap(second, 'History')
  const review = second.getByRole('button', { name: 'Review Upper A' })
  await expect(review).toHaveCount(1)
  await second.reload()
  await tap(second, 'History')
  await expect(review).toHaveCount(1)
  await review.click()
  const source = process.env['SITE_FIRST'] ? 'Synced' : 'This device'
  await second.getByRole('radio', { name: `${source} 50 kg × 7` }).check()
  await tap(second, 'Keep 50 kg × 7')
  await expect(
    second.getByRole('status').filter({ hasText: /^Synced$/ }),
  ).toBeVisible()

  for (const profile of [first, second]) {
    await profile.reload()
    await expect(profile.getByText('Synced', { exact: true })).toBeVisible()
    await expect(
      profile.getByRole('heading', { name: 'Lower A' }),
    ).toBeVisible()
    await tap(profile, 'History')

    await expect(
      profile.getByRole('button', { name: 'Review Upper A' }),
    ).toHaveCount(0)
    await expect(
      profile.getByRole('button', { name: 'R5 · Upper A · Partial' }),
    ).toHaveCount(1)
    await expect(
      profile.getByText('Lat Pulldown · 50 kg × 7', { exact: true }),
    ).toBeVisible()
  }

  await site.close()
})

test('divergent skip and offline finish reopen on Lower A with one review and Undo restores the skip across profiles', async ({
  page,
  browser,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const site = await browser.newPage()
  const connect = createSession()
  await connect(page, false)
  await connect(site, true)
  await expect(site.getByText('Synced')).toBeVisible()
  await site.context().setOffline(true)
  await tap(site, 'Start workout')
  await tap(site, 'Log set 1')
  await tap(site, 'Finish')
  await tap(site, 'Save & finish')
  await expect(
    site.getByRole('heading', { name: 'Upper A saved' }),
  ).toBeVisible()
  await tap(page, 'Skip workout')
  await tap(page, 'Confirm skip')
  await expect(page.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await expect(page.getByText('Synced')).toBeVisible()

  await site.context().setOffline(false)
  await expect(site.getByText('Conflict · Check History')).toBeVisible()
  await site.reload()

  await expect(site.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await tap(site, 'History')
  await tap(site, 'Review Upper A')
  await site.getByRole('radio', { name: /This device.*50 kg × 8/ }).check()
  await tap(site, 'Keep 50 kg × 8')
  await expect(
    site.getByRole('status').filter({ hasText: /^Synced$/ }),
  ).toBeVisible()
  await page.reload()
  await tap(page, 'History')
  await expect(
    page.getByText('Lat Pulldown · 50 kg × 8', { exact: true }),
  ).toBeVisible()
  await tap(site, 'Undo')
  await expect(site.getByText('Conflict · Check History')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Lower A' })).toBeVisible()
  await tap(page, 'History')
  await expect(page.getByText('Skipped', { exact: true })).toBeVisible()
  await expect(
    page.getByText('Lat Pulldown · 50 kg × 8', { exact: true }),
  ).toHaveCount(0)
  await site.close()
})

test('an aborted local finish reopens the same draft with its logged set', async ({
  page,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const connect = createSession()
  await connect(page, false)
  await tap(page, 'Start workout')
  await tap(page, 'Log set 1')
  await expect(page.getByText('Synced')).toBeVisible()
  await tap(page, 'Finish')
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      const request = put.call(this, value, key)

      if (!JSON.stringify(value).includes('"key":"workout:')) return request

      IDBObjectStore.prototype.put = put
      this.transaction.abort()

      return request
    }
  })

  await tap(page, 'Save & finish')

  await expect(page.getByRole('alert')).toContainText(
    'Your workout is still open',
  )
  await page.reload()
  await expect(page.getByText('1 logged')).toBeVisible()
  await expect(page.getByText('Log set 2')).toBeVisible()
})

test('the Site resumes a one-set machine switch and the owner receives the saved block and freestyle trial', async ({
  page,
  browser,
}) => {
  test.skip(!process.env['REHEARSAL_TOKEN'], 'Requires isolated local Supabase')
  const connect = createSession()
  const site = await browser.newPage()
  await connect(page, false)
  await tap(page, 'Lat Pulldown')
  await tap(page, 'Progression')
  await page.getByLabel('Progress sets').selectOption('Independently')
  await tap(page, 'Done')
  await tap(page, 'Today')
  await tap(page, 'Start workout')
  await tap(page, 'Log set 1')
  await tap(page, 'Switch')
  await tap(page, 'Machine')
  await tap(page, 'Tower 1')
  await tap(page, 'Continue')
  await tap(page, 'This set only')
  await expect(page.getByLabel('Weight in kg')).toHaveValue('40')
  await expect(page.getByText('Synced')).toBeVisible()

  await connect(site, true)

  await expect(site.getByLabel('Weight in kg')).toHaveValue('40')
  await tap(site, 'Log set 2')
  await expect(site.getByLabel('Weight in kg')).toHaveValue('50')
  await tap(site, 'Log set 3')
  await tap(site, 'Finish')
  await tap(site, 'Save & finish')
  await tap(site, 'Plan')
  await tap(site, 'Finish Base')
  await tap(site, 'Finish & enter freestyle')
  await tap(site, 'Start freestyle')
  await tap(site, 'Add exercise')
  await site.getByLabel('Exercise', { exact: true }).fill('Bench Press')
  await site.getByLabel('Station').selectOption({ label: 'Rack' })
  await site.getByLabel('Weight (kg)').fill('75')
  await site.getByLabel('Reps').fill('8')
  await tap(site, 'Log trial')
  await tap(site, 'Save freestyle')
  await tap(site, 'Add next block')
  await tap(site, 'Save draft')
  await tap(site, 'Start Strength')
  await expect(site.getByText('Strength · Round 1 of 8')).toBeVisible()
  await expect(site.getByText('Synced')).toBeVisible()

  await page.reload()

  await expect(page.getByText('Strength · Round 1 of 8')).toBeVisible()
  await tap(page, 'History')
  await expect(page.getByText('Bench Press · Rack · 75 kg × 8')).toBeVisible()
  await site.close()
})
