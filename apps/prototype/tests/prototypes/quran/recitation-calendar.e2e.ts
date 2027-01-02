import AxeBuilder from '@axe-core/playwright'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { expect, type Page, test } from '@playwright/test'
import { buildBookPage } from '@prototype/hifz-revision-planner/test-utils/book-page'
import { buildSchedule } from '@prototype/hifz-revision-planner/schedule'
import { mockGoogleSignIn } from './sign-in-fixture'
import { expectNextOnLeft, getMushafWords } from '../../reading-navigation'
import page291 from '../../../public/qul-1405h/p291.json'
import page292 from '../../../public/qul-1405h/p292.json'

const bookHeaders = {
  'Content-Range': '0-0/1',
  'Access-Control-Expose-Headers': 'Content-Range',
}

async function openSignedInBook(page: Page) {
  await page.goto('./hifz-revision-planner/')
  await page.getByRole('button', { name: 'Page menu' }).click()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
}

test('aligns weekly page numbers right to left and opens the preview from a recitation count', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'weekly-pages',
  )

  const repeated = buildBookPage({
    page: 291,
    first_aayah: [17, 87],
    last_aayah: [17, 96],
    start_date: '2026-12-21',
    completions: [
      {
        scheduled_date: '2026-12-22',
        completed_date: '2026-12-22',
        mistakes: 1,
        repeats: [
          {
            from_aayah: [17, 90],
            to_aayah: [17, 95],
            recited_date: '2026-12-23',
            recorded_at: '2026-12-23T11:30:00Z',
          },
        ],
      },
    ],
  })

  const next = buildBookPage({
    page: 292,
    first_aayah: [17, 97],
    last_aayah: [17, 104],
    start_date: repeated.start_date,
  })

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: { ...bookHeaders, 'Content-Range': '0-1/2' },
      json: [repeated, next],
    }),
  )

  await openSignedInBook(page)
  await page.getByText('This week', { exact: true }).click()

  const day = page.getByRole('group', { name: 'الإسراء' }).filter({
    has: page.getByRole('button', { name: /Preview page 291/ }),
  })

  await expect(day).toBeVisible()
  const first = day.getByRole('button', { name: /Preview page 291/ })
  const last = day.getByRole('button', { name: /Preview page 292,/ })

  await expectNextOnLeft(first, day.getByText('الإسراء'))
  await expectNextOnLeft(last, first)
  await expect(first).toHaveAccessibleName('Preview page 291 ×1, 17:87–96')
  await expect(first).toHaveAccessibleDescription('Recited 1 time')
  await expect(last).toHaveText('292')

  const linkCentre = (number: number) =>
    day.getByText(String(number), { exact: true }).evaluate((link) => {
      const { top, height } = link.getBoundingClientRect()

      return top + height / 2
    })

  const [withCount, withoutCount] = await Promise.all([
    linkCentre(291),
    linkCentre(292),
  ])

  expect(withCount).toBeCloseTo(withoutCount, 0)

  await first.getByText('×1').click()

  const dialog = page.getByRole('dialog')
  const passage = dialog.getByRole('button', { name: /Last practised/ })
  const opening = passage.getByText(/وَقَالُواْ/).last()
  const closing = passage.getByText(/رَّسُولٗا/).last()

  await expect(passage).toHaveAttribute('aria-pressed', 'true')
  await expect(opening).toBeVisible()
  await expect(closing).toBeVisible()
  expect((await closing.boundingBox())?.y).toBeGreaterThan(
    (await opening.boundingBox())?.y ?? Infinity,
  )

  await dialog
    .getByRole('button', { name: 'Practise selected passage' })
    .click()
  await expect(dialog.getByRole('heading', { name: '17:90–95' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Back to preview' }).click()
  await expect(
    dialog.getByRole('button', { name: 'Practise selected passage' }),
  ).toBeFocused()
})

test('groups ten weekly pages under five surahs and wraps the sixth page below the first', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 393, height: 852 })
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'busy-week',
  )

  const rows = [
    [286, 17, 39, 49],
    [287, 17, 50, 58],
    [288, 17, 59, 66],
    [289, 17, 67, 75],
    [291, 17, 87, 96],
    [292, 17, 97, 104],
    [294, 18, 5, 15],
    [305, 19, 1, 11],
    [313, 20, 13, 37],
    [322, 21, 1, 10],
  ] as const

  const pages = rows.map(([number, surah, first, last]) =>
    buildBookPage({
      page: number,
      first_aayah: [surah, first],
      last_aayah: [surah, last],
      start_date: '2026-12-21',
    }),
  )

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: { ...bookHeaders, 'Content-Range': '0-9/10' },
      json: pages,
    }),
  )

  await openSignedInBook(page)
  await page.getByText('This week', { exact: true }).click()

  const group = (name: string) => page.getByRole('group', { name })
  const isra = group('الإسراء')

  await expect(isra.getByRole('button')).toHaveCount(6)
  await expect(group('الكهف')).toContainText('294')
  await expect(group('مريم')).toContainText('305')
  await expect(group('طه')).toContainText('313')
  await expect(group('الأنبياء')).toContainText('322')

  const position = (number: number) =>
    isra.getByText(String(number), { exact: true }).evaluate((label) => {
      const { x, y } = label.getBoundingClientRect()

      return { x, y }
    })

  const [first, fifth, sixth] = await Promise.all([
    position(286),
    position(291),
    position(292),
  ])

  expect(fifth.y).toBe(first.y)
  expect(sixth.y).toBeGreaterThan(first.y)
  expect(sixth.x).toBeCloseTo(first.x, 0)
})

test('tomorrow’s preview fits the phone and clears passage shading when the whole page is selected', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-22T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'marked-page',
  )

  const record = buildBookPage({
    edition: 'qul-1405h',
    page: 291,
    first_aayah: [17, 87],
    last_aayah: [17, 96],
    start_date: '2026-12-21',
    completions: [
      {
        scheduled_date: '2026-12-22',
        completed_date: '2026-12-22',
        mistakes: 3,
        marks: [
          { ref: '17:87:2', kind: 'Mistake' },
          { ref: '17:90:2', kind: 'Peek' },
          { ref: '17:93:4', kind: 'Tashkeel' },
        ],
      },
    ],
  })

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [record] }),
  )

  await openSignedInBook(page)

  await page.getByText('Tomorrow', { exact: true }).click()
  await page
    .getByRole('region', { name: 'Tomorrow' })
    .getByRole('button', { name: 'Preview page 291, 17:87–96' })
    .click()

  const preview = page.getByRole('dialog')
  await preview.getByRole('button', { name: /View on page/ }).click()
  await expect(preview.locator('[data-mistake="Mistake"]')).toHaveText('رَحۡمَةٗ')
  await expect(preview.locator('[data-mistake="Peek"]')).toHaveText('لَن')
  await expect(preview.locator('[data-mistake="Tashkeel"]')).toHaveText('بَيۡتٞ')
  await expect(
    preview.getByRole('button', { name: 'Practise 17:87–93' }),
  ).toBeVisible()
  await preview.getByRole('button', { name: 'Whole page' }).click()
  await expect(preview.locator('[data-highlighted=true]')).toHaveCount(0)

  await page.setViewportSize({ width: 393, height: 695 })
  const sheet = preview.getByRole('region', { name: 'Page 291' })
  const number = preview.getByText('291', { exact: true })

  await expect(sheet).toBeInViewport({ ratio: 1 })
  expect((await sheet.boundingBox())?.width).toBeGreaterThan(340)

  const panel = await preview.boundingBox()
  const footer = await number.boundingBox()

  if (!panel || !footer) throw new Error('Missing preview or page number')

  expect(panel.y + panel.height - footer.y - footer.height).toBeGreaterThan(10)
})

test('the former cycle link opens the account book and only page 297 advances to 14 January after review', async ({
  page,
  baseURL,
}) => {
  const revision = new Date('2027-01-04T12:00:00')
  await page.clock.setFixedTime(revision)
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'cycle-fixture',
  )

  await page.route('**/auth/v1/user', (route) =>
    route.fulfill({
      json: {
        id: 'cde32903-8a24-4ade-9c2c-9c31cdee3a91',
        user_metadata: { hifz_cycle_start: '2026-12-20' },
      },
    }),
  )

  const pages = [
    buildBookPage({
      edition: 'qul-1405h',
      page: 297,
      first_aayah: [18, 28],
      last_aayah: [18, 34],
      start_date: '2026-10-15',
    }),
    buildBookPage({
      edition: 'qul-1405h',
      page: 301,
      first_aayah: [18, 62],
      last_aayah: [18, 74],
      start_date: '2026-10-17',
    }),
  ].map((entry) => ({
    ...entry,
    completions: buildSchedule(entry.start_date)
      .filter((day) => day.activity === 'Recite')
      .map(({ date }) => ({
        scheduled_date: date,
        completed_date: date,
        mistakes: null,
      })),
  }))

  let saved: readonly unknown[] = pages
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: { ...bookHeaders, 'Content-Range': '0-1/2' },
      json: saved,
    }),
  )

  await page.route('**/rest/v1/prototype_hifz_completions', (route) => {
    const reading: unknown = route.request().postDataJSON()
    const { page: number } = z.object({ page: z.number() }).parse(reading)

    saved = pages.map((entry) => {
      if (entry.page !== number) return entry

      return { ...entry, completions: [...entry.completions, reading] }
    })

    return route.fulfill({ status: 201 })
  })

  await openSignedInBook(page)
  const allPages = page.getByRole('button', { name: /All pages.*Progression/ })
  await allPages.waitFor()
  await page.clock.setFixedTime(new Date('2026-12-29T12:00:00'))
  await page.goto('./hifz-revision-planner/?simulate=cycle')
  await allPages.click()

  const waiting = page.getByRole('button', {
    name: /Page (297|301).*1–9.*Enters Wed 30 Dec/,
  })
  const archive = page.getByRole('region', { name: 'Graduated' })

  await expect(waiting).toHaveCount(2)
  await waiting.first().click()
  await expect(page.getByRole('dialog')).toContainText('Page 297')
  await page.getByRole('button', { name: 'Close page details' }).click()
  await page.clock.setFixedTime(new Date('2026-12-30T12:00:00'))
  await page.reload()
  await allPages.click()

  await expect(waiting).toHaveCount(0)
  await expect(page.getByText('Next cycle · Sat 9 Jan')).toBeVisible()
  await expect(
    archive.getByText('Graduated · Wednesday 30 December 2026'),
  ).toHaveCount(2)

  const revisions = [
    { number: 297, date: 'Mon 4 Jan' },
    { number: 301, date: 'Wed 6 Jan' },
  ]

  for (const { number, date } of revisions) {
    const entry = archive.getByRole('article', {
      name: new RegExp(`Page ${number}`),
    })

    await expect(entry.getByText(`Next revision · ${date}`)).toBeVisible()

    await entry.getByRole('button', { name: 'Mistake history' }).click()
    await expect(page.getByRole('dialog')).toContainText(`Page ${number}`)
    await page.keyboard.press('Escape')
  }

  await page.clock.setFixedTime(revision)
  await page.reload()
  const reading = page.getByRole('form', {
    name: /Page 297.*scheduled 2027-01-04/,
  })

  await reading
    .getByLabel('Screenshot', { exact: true })
    .setInputFiles(join(dirname(test.info().file), 'sample-297.png'))
  const confirm = reading.getByRole('button', { name: 'Use page 297' })
  await confirm.or(reading.getByText('2 mistakes')).waitFor()
  if (await confirm.isVisible()) await confirm.click()

  await expect(reading.getByText('2 mistakes')).toBeVisible()
  await reading.getByRole('button', { name: /Complete Page 297/ }).click()

  await expect(reading).toHaveCount(0)
  await allPages.click()
  await expect(
    archive.getByRole('article', { name: /Page 297/ }),
  ).toContainText('Next revision · Thu 14 Jan')
  await expect(
    archive.getByRole('article', { name: /Page 301/ }),
  ).toContainText('Next revision · Wed 6 Jan')

  await page.reload()
  await expect(page.getByText('No outstanding recitations.')).toBeVisible()
})

test('the former page 291 link opens the account book, records salah from the preview and shows saved marks in tomorrow’s Adaptive preview', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'salah-fixture',
  )

  const passage = buildBookPage({
    edition: 'qul-1405h',
    page: 291,
    first_aayah: [17, 87],
    last_aayah: [17, 96],
  })

  let readings: readonly Record<string, unknown>[] = []
  const fields = z.record(z.string(), z.unknown())
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: bookHeaders,
      json: [{ ...passage, completions: readings }],
    }),
  )

  await page.route('**/rest/v1/prototype_hifz_completions', (route) => {
    readings = [fields.parse(route.request().postDataJSON())]

    return route.fulfill({ status: 201 })
  })

  await page.route('**/rest/v1/prototype_hifz__salah', (route) => {
    const passage = fields.parse(route.request().postDataJSON())
    readings = readings.map((reading) => ({
      ...reading,
      salah: [{ ...passage, recorded_at: '2026-12-21T13:00:00Z' }],
    }))

    return route.fulfill({ status: 201 })
  })

  await openSignedInBook(page)
  await page.getByRole('button', { name: 'New page' }).waitFor()

  await page.goto('./hifz-revision-planner/?simulate=291')
  await expect(page.getByRole('button', { name: 'New page' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Use sample screenshot' }),
  ).toHaveCount(0)
  await page
    .getByLabel('Screenshot', { exact: true })
    .setInputFiles(join(dirname(test.info().file), 'sample-291.png'))

  const confirm = page.getByRole('button', { name: 'Use page 291' })
  await confirm.or(page.getByText('3 mistakes')).waitFor()
  if (await confirm.isVisible()) await confirm.click()

  await expect(page.getByText('3 mistakes')).toBeVisible()
  await expect(page.getByText(/Page number unclear/)).toHaveCount(0)
  await page.getByRole('button', { name: /Full aayah 90/ }).click()
  await expect(page.getByText('وَقَالُواْ')).toBeVisible()
  await page.getByRole('button', { name: /Complete Page 291/ }).click()
  await page.getByText('Reading results', { exact: true }).click()
  await page.getByText('Details', { exact: true }).click()
  await page.getByRole('button', { name: 'Preview passage 17:89–96' }).click()
  const preview = page.getByRole('dialog')
  await preview.getByRole('button', { name: 'Reading settings' }).click()
  await page.getByRole('button', { name: 'Adaptive' }).click()
  await page.getByRole('slider', { name: 'Text size' }).press('End')
  await page.getByRole('button', { name: 'Done', exact: true }).click()

  const marks = preview
    .getByRole('region', { name: 'Page 291' })
    .locator('mark')

  await expect(marks).toHaveText(['Mistake تَفۡجُرَ', 'Peek أَوۡ', 'Mistake ٱلۡأَرۡضِ'])
  await marks.last().scrollIntoViewIfNeeded()
  await expect(marks.last()).toBeInViewport()
  await expect(
    preview.getByRole('button', { name: 'Close preview' }),
  ).toBeInViewport()

  await preview
    .getByRole('button', { name: /Recited in salah for 17:89–96/ })
    .click()
  await expect(preview.getByText('Recited in salah · 21 Dec')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByText('Tomorrow', { exact: true }).click()
  await page
    .getByRole('region', { name: 'Tomorrow' })
    .getByRole('button', { name: /Preview page 291,/ })
    .click()

  await preview.getByRole('button', { name: /View on page/ }).click()
  await expect(marks).toHaveText(['Mistake تَفۡجُرَ', 'Peek أَوۡ', 'Mistake ٱلۡأَرۡضِ'])
  await page.keyboard.press('Escape')
  await page.reload()

  await expect(
    page.getByText('Recited in salah · 21 Dec').first(),
  ).toBeVisible()
})

test('opens the page field directly after signing in to enrol a page', async ({
  page,
  baseURL,
}) => {
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'book-fixture',
  )
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [buildBookPage()] }),
  )

  await openSignedInBook(page)
  await page.getByRole('button', { name: 'New page' }).click()
  await expect(page.getByRole('spinbutton', { name: 'Page' })).toBeVisible()
  await expect(page.getByLabel('Mushaf source')).toHaveCount(0)
})

for (const { core, first, last } of [
  { core: 291, first: 89, last: 97 },
  { core: 292, first: 96, last: 103 },
]) {
  test(`Today lists page ${core} once and shades only 17:${first}–${last} across both sheets`, async ({
    page,
    baseURL,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
    await mockGoogleSignIn(
      page,
      new URL('quran-translation-grammar/', baseURL).href,
      'split-passage',
    )

    const passage = buildBookPage({
      edition: 'qul-1405h',
      page: core,
      first_aayah: [17, first],
      last_aayah: [17, last],
    })

    await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
      route.fulfill({ headers: bookHeaders, json: [passage] }),
    )

    await openSignedInBook(page)
    const today = page.getByRole('region', { name: 'Recitations' })
    const preview = page.getByRole('dialog')
    const next = preview.getByRole('button', { name: 'Next page' })

    await expect(
      today.getByRole('button', { name: /Preview page/ }),
    ).toHaveCount(1)
    await today
      .getByRole('button', {
        name: `Preview page ${core}, 17:${first}–${last}`,
      })
      .click()

    await preview.getByRole('button', { name: /View on page/ }).click()

    for (const sheet of [page291, page292]) {
      const words = sheet.lines
        .flatMap((line) => line.tokens)
        .filter(({ ref }) => {
          const verse = Number(ref?.split(':')[1])

          return verse >= first && verse <= last
        })

      const region = preview.getByRole('region', { name: `Page ${sheet.page}` })

      await expect(region.locator('[data-highlighted=true]')).toHaveText(
        words.map(({ text }) => text),
      )
      if (sheet === page291) await next.click()
    }

    await preview.getByRole('button', { name: 'Previous page' }).click()

    await expect(
      preview.getByRole('region', { name: 'Page 291' }),
    ).toBeVisible()
  })
}

test('fits both orientations, shades only the partial page and restores the scrolled form on Escape', async ({
  page,
  baseURL,
  isMobile,
}) => {
  const portrait = { width: isMobile ? 350 : 390, height: 600 }
  await page.setViewportSize(portrait)
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'preview-fixture',
  )
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [buildBookPage()] }),
  )

  await openSignedInBook(page)
  await page.getByRole('button', { name: 'New page' }).click()
  await page.getByLabel('Page', { exact: true }).fill('291')
  await page.getByLabel('Last aayah').fill('17:97')
  const trigger = page.getByRole('button', { name: /Preview passage/ })
  await page
    .getByRole('button', { name: 'Start today' })
    .scrollIntoViewIfNeeded()
  await trigger.focus()
  await page.evaluate(() => document.fonts.ready)
  const position = await page.evaluate(() => window.scrollY)
  expect(position).toBeGreaterThan(0)

  await trigger.press('Enter')
  const preview = page.getByRole('dialog')
  await expect(
    preview.getByRole('region', { name: 'Page 291' }),
  ).toBeInViewport({ ratio: 1 })

  await expect(preview.locator('[data-highlighted=true]')).toHaveCount(0)

  await page.setViewportSize({ width: 600, height: 390 })
  const next = preview.getByRole('button', { name: 'Next page' })
  await expectNextOnLeft(
    next,
    preview.getByRole('button', { name: 'Previous page' }),
  )
  await next.click()
  await expect(
    preview.getByRole('region', { name: 'Page 292' }),
  ).toBeInViewport({ ratio: 1 })

  const highlighted = preview.locator('[data-highlighted=true]').first()
  await expect(highlighted).toHaveCSS('color', 'rgb(18, 38, 69)')
  await expect(highlighted).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(
    preview
      .locator('[data-centered]')
      .filter({ has: page.locator('[data-highlighted=true]') })
      .first(),
  ).toHaveCSS('background-image', /linear-gradient/)

  await page.setViewportSize(portrait)
  await page.keyboard.press('Escape')

  await expect(trigger).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(position)
})

test('places stage 1–1 under 1 November for a 25 October start', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-10-25T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'book-fixture',
  )
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: bookHeaders,
      json: [buildBookPage({ start_date: '2026-10-25' })],
    }),
  )

  await openSignedInBook(page)
  await page.getByText('This week', { exact: true }).click()
  await page.getByText('Grid view').click()
  await page.getByRole('button', { name: 'Next week' }).click()

  const header = page.getByRole('columnheader', { name: '1 Nov' })
  const stage = page.getByRole('cell', { name: '1–1 begins · Rest' })
  await stage.scrollIntoViewIfNeeded()

  await expect(stage).toHaveJSProperty(
    'cellIndex',
    await header.evaluate((cell: HTMLTableCellElement) => cell.cellIndex),
  )
  await expect(stage).toBeInViewport()
  await expect(
    page.getByRole('button', { name: 'Page 2', exact: true }),
  ).toBeInViewport()
})

test('shows the 22 December completion in both views after reloading in Tokyo', async ({
  page,
  baseURL,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 })

  const device = await page.context().newCDPSession(page)
  await device.send('Emulation.setTimezoneOverride', {
    timezoneId: 'America/Los_Angeles',
  })

  await page.clock.setFixedTime(new Date('2026-12-23T02:00:00Z'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'recitation-fixture',
  )

  const completions: unknown[] = []
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({
      headers: bookHeaders,
      json: [{ ...buildBookPage(), completions }],
    }),
  )

  await page.route('**/rest/v1/prototype_hifz_completions', (route) => {
    completions.push(route.request().postDataJSON())

    return route.fulfill({ status: 201 })
  })

  await openSignedInBook(page)

  await page.getByText('Overdue', { exact: false }).first().click()
  await page.getByRole('button', { name: /Page 2.*21 Dec$/ }).click()
  const monday = page.getByRole('form', { name: /scheduled 2026-12-21/ })
  await expect(monday).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()?.width,
  )

  await page.getByText('This week', { exact: true }).click()
  await page.getByText('Grid view').click()
  const calendar = page.getByRole('region', { name: 'Weekly calendar' })
  const row = calendar.getByRole('button', { name: 'Page 2', pressed: true })
  const header = calendar.getByRole('columnheader', { name: '21 Dec' })
  const column = await header.evaluate(
    (cell: HTMLTableCellElement) => cell.cellIndex,
  )

  await expect(
    calendar.getByRole('cell', { name: 'Overdue' }),
  ).toHaveJSProperty('cellIndex', column)
  await expect(
    calendar.getByRole('columnheader', { name: '22 Dec' }),
  ).toHaveAttribute('aria-current', 'date')
  await expect(
    calendar.getByRole('cell', { name: 'Due today' }),
  ).toHaveJSProperty('cellIndex', column + 1)

  const audit = await new AxeBuilder({ page }).include('main').analyze()

  expect(audit.violations).toEqual([])

  await monday.getByRole('spinbutton').press('Tab')
  await expect(monday.getByRole('button', { name: /Complete/ })).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(row).toBeFocused()
  await expect(row).toBeInViewport()

  const completed = calendar.getByRole('cell', { name: /Completed/ })
  await expect(completed).toHaveJSProperty('cellIndex', column)

  await device.send('Emulation.setTimezoneOverride', {
    timezoneId: 'Asia/Tokyo',
  })

  await page.reload()
  await expect(calendar).toBeVisible()

  await expect(
    calendar.getByRole('columnheader', { name: '23 Dec' }),
  ).toHaveAttribute('aria-current', 'date')
  await expect(completed).toHaveJSProperty('cellIndex', column)
  await expect(completed).toHaveText(/22 Dec/)

  await page
    .getByRole('button', { name: /All pages.*Progression/ })
    .press('Enter')
  await page.getByText('Compare stages').press('Enter')

  if (!isMobile) await page.setViewportSize({ width: 667, height: 375 })

  const ledger = page.getByRole('region', { name: 'Stage columns' })
  const label = ledger.getByRole('button', { name: 'Page 2', exact: true })
  const before = await label.boundingBox()
  const stageAudit = await new AxeBuilder({ page }).include('main').analyze()

  expect(stageAudit.violations.map(({ id }) => id)).toEqual([])

  const last = ledger.getByRole('button', { name: /Page 2, 1–9,/ })
  await label.focus()

  for (const stage of await ledger.getByRole('cell').all()) {
    await page.keyboard.press('Tab')

    await expect(stage.getByRole('button')).toBeFocused()
    await expect(stage.getByRole('button')).toBeInViewport({ ratio: 1 })
  }

  const position = await ledger.evaluate((element) => element.scrollLeft)
  expect(position).toBeGreaterThan(0)

  await page.keyboard.press('Enter')

  const details = page.getByRole('dialog')

  await details.getByText('All stages').click()
  await expect(
    details.getByRole('row', { name: /21 Dec.*Completed.*22 Dec/ }),
  ).toBeVisible()

  await details.getByRole('button', { name: /Repeated for/ }).press('Tab')

  await expect(
    details.getByRole('button', { name: 'Close page details' }),
  ).toBeFocused()

  await page.keyboard.press('Escape')

  await expect(last).toBeFocused()
  await expect(last).toBeInViewport({ ratio: 1 })
  await expect(label).toBeInViewport()
  expect((await label.boundingBox())?.x).toBe(before?.x)
  expect(await ledger.evaluate((element) => element.scrollLeft)).toBe(position)
})

test('returns focus and scroll position to the passage after scrolling through mistake history', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'history-fixture',
  )
  const passage = buildBookPage({
    completions: [21, 22, 23, 24, 25].map((day) => ({
      scheduled_date: `2026-12-${day}`,
      completed_date: `2026-12-${day}`,
      mistakes: 1,
      marks: [{ ref: '2:2:1', kind: 'Peek', history: 'Yellow' }],
    })),
  })

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [passage] }),
  )

  await openSignedInBook(page)
  await page.getByText('This week', { exact: true }).click()
  await page.getByText('Grid view').click()
  const trigger = page.getByRole('button', { name: 'Mistake history' })
  await trigger.focus()
  await page.evaluate(() => document.fonts.ready)
  const position = await page.evaluate(() => window.scrollY)
  expect(position).toBeGreaterThan(0)

  await trigger.press('Enter')
  const history = page.getByRole('dialog', { name: 'Mistake history' })
  await history.getByText('Marked in 5 readings').click()
  await history
    .getByText(/1 mistake · Scheduled 21 Dec/)
    .scrollIntoViewIfNeeded()

  expect(await history.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
  expect(
    await history.evaluate((node) => node.scrollWidth - node.clientWidth),
  ).toBe(0)
  expect(
    (await new AxeBuilder({ page }).include('[role="dialog"]').analyze())
      .violations,
  ).toEqual([])

  await page.keyboard.press('Escape')

  await expect(trigger).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(position)
})

test('hides the manual count when the word editor opens in the built ledger', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'marks-fixture',
  )
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [buildBookPage()] }),
  )

  await openSignedInBook(page)
  const count = page.getByLabel(/Mistakes for/)
  await expect(count).toBeVisible()

  await page.getByRole('button', { name: 'Mark words' }).click()

  await expect(
    page.getByRole('textbox', { name: 'Word reference' }),
  ).toBeFocused()
  await expect(count).toBeHidden()
})

test('keeps a local screenshot visible at the last mark and clears it on cancel or navigation', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'marks-fixture',
  )
  const passage = buildBookPage({
    edition: 'qul-1405h',
    page: 291,
    first_aayah: [17, 90],
    last_aayah: [17, 95],
  })

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [passage] }),
  )

  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./mushaf-reader/?page=291')
  const sheet = page.getByRole('region', { name: 'Page 291' })
  const words = getMushafWords(sheet)
  const refs = page291.lines.flatMap((line) =>
    line.tokens.map((token) => token.ref).filter(Boolean),
  )

  await expect(words).toHaveCount(refs.length)
  await words.evaluateAll((elements, refs) => {
    const colours = new Map([
      ['17:90:1', '#d51932'],
      ['17:91:4', '#875029'],
      ['17:92:2', '#d51932'],
      ['17:92:3', '#d51932'],
      ['17:92:8', '#875029'],
      ['17:93:2', '#d51932'],
      ['17:93:16', '#d51932'],
      ['17:94:7', '#875029'],
      ['17:95:5', '#d51932'],
    ])

    elements.forEach((element, index) => {
      const colour = colours.get(refs[index] ?? '') ?? 'black'

      element.setAttribute('style', `color:${colour}`)
    })
  }, refs)

  const pageNumber = page.getByText('291', { exact: true })
  await expect(pageNumber).toBeVisible()

  const buffer = await sheet.screenshot({
    mask: [pageNumber],
    maskColor: 'white',
  })

  if (viewport) await page.setViewportSize(viewport)

  await openSignedInBook(page)
  const file = { name: 'synthetic.png', mimeType: 'image/png', buffer }
  const picker = page.getByLabel('Screenshot', { exact: true })
  await picker.setInputFiles(file)

  await expect(page.getByText(/Page number unclear/)).toBeVisible()
  await page.getByRole('button', { name: 'Use page 291' }).click()
  await expect(page.getByText('8 mistakes')).toBeVisible()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByText('Edit mark 17:92:8').click()
  await expect(page.getByLabel('Mark 17:92:8', { exact: true })).toHaveValue(
    'Peek',
  )
  await expect(
    page.getByRole('button', { name: /Full aayah 92.*Peek/ }),
  ).toBeVisible()
  const preview = page.getByRole('img', { name: 'Screenshot preview' })
  await page.getByText('Edit mark 17:95:5').click()
  const last = page.getByLabel('Mark 17:95:5', { exact: true })
  await last.focus()

  await expect(last).toBeInViewport()
  await expect(preview).toBeInViewport()
  const imagePanel = page.getByRole('region', { name: 'Scroll screenshot' })
  await expect(imagePanel).toBeInViewport()
  await imagePanel.press('End')

  await expect
    .poll(() => imagePanel.evaluate((panel) => panel.scrollTop))
    .toBeGreaterThan(0)
  await expect(last).toBeInViewport()
  const audit = await new AxeBuilder({ page }).include('main').analyze()

  expect(audit.violations).toEqual([])
  await page.getByRole('button', { name: 'Cancel review' }).click()

  await expect(preview).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Enter mistakes manually' }),
  ).toBeFocused()

  await picker.setInputFiles(file)
  await expect(preview).toBeVisible()
  await picker.setInputFiles({
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from('broken'),
  })

  await expect(page.getByText(/Cannot read this image/)).toBeVisible()
  await expect(preview).toHaveCount(0)

  await picker.setInputFiles(file)
  await expect(preview).toBeVisible()
  await page.getByRole('button', { name: /All pages.*Progression/ }).click()
  await page.getByRole('button', { name: 'Today', exact: true }).click()

  await expect(preview).toHaveCount(0)
})

test('keeps the original full-page preview through a cancelled replacement and a failed save', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'retry-fixture',
  )
  const passage = buildBookPage({
    edition: 'qul-1405h',
    page: 291,
    first_aayah: [17, 87],
    last_aayah: [17, 96],
  })
  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [passage] }),
  )
  await page.route('**/rest/v1/prototype_hifz_completions', (route) =>
    route.fulfill({ status: 503 }),
  )
  await openSignedInBook(page)
  const form = page.getByRole('form', { name: /Page 291/ })
  const preview = form.getByRole('img', { name: 'Screenshot preview' })
  async function upload() {
    await form
      .getByLabel('Screenshot', { exact: true })
      .setInputFiles(join(dirname(test.info().file), 'sample-291.png'))
    const confirm = form.getByRole('button', { name: 'Use page 291' })
    await confirm
      .or(form.getByText('Check the highlighted words before saving.'))
      .waitFor()
    if (await confirm.isVisible()) await confirm.click()
  }
  await upload()
  await form.getByText('Edit mark 17:90:6').click()
  await form.getByRole('button', { name: 'Remove 17:90:6' }).click()
  await form.getByRole('button', { name: 'Change image' }).click()
  await upload()
  await expect(form.getByText('New marks · 3 words')).toBeVisible()
  await expect(form.getByRole('button', { name: /Edit mark/ })).toHaveCount(0)
  await form.getByRole('button', { name: 'Cancel change' }).click()
  await expect(form.getByText('2 mistakes')).toBeVisible()
  await form.getByRole('button', { name: 'Manual count' }).click()
  await form.getByRole('button', { name: 'Back to screenshot' }).click()
  await form.getByRole('button', { name: /Complete Page/ }).click()
  await expect(form.getByRole('button', { name: /Retry save/ })).toBeVisible()
  await expect(preview).toBeVisible()
  await expect(form.getByText('2 mistakes')).toBeVisible()
})

test('rejects a mismatched screenshot and sends only the manual reading', async ({
  page,
  baseURL,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
  await mockGoogleSignIn(
    page,
    new URL('quran-translation-grammar/', baseURL).href,
    'marks-fixture',
  )
  const passage = buildBookPage({ edition: 'qul-1405h' })
  const submissions: unknown[] = []

  await page.route('**/rest/v1/prototype_hifz_pages?**', (route) =>
    route.fulfill({ headers: bookHeaders, json: [passage] }),
  )
  await page.route('**/rest/v1/prototype_hifz_completions', (route) => {
    submissions.push(route.request().postDataJSON())

    return route.fulfill({ status: 503 })
  })

  await openSignedInBook(page)
  const screenshot = page.getByLabel('Screenshot', { exact: true })
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 590
    canvas.height = 1280
    const context = canvas.getContext('2d')

    if (!context) throw new Error('Missing canvas')

    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = 'black'
    context.font = '20px Arial'
    context.fillText('604', 32, 1176)

    return canvas.toDataURL().split(',')[1] ?? ''
  })

  await screenshot.setInputFiles({
    name: 'wrong.png',
    mimeType: 'image/png',
    buffer: Buffer.from(encoded, 'base64'),
  })

  await expect(
    page.getByText(/Screenshot shows page 604.*Choose page 2/),
  ).toBeVisible()
  const preview = page.getByRole('img', { name: 'Screenshot preview' })
  await expect(preview).toBeVisible()

  await page.getByText('Enter mistakes manually').click()
  await page.getByText('Mark words').click()
  await page.getByLabel('Word reference').fill('2:2:1')
  await page.getByRole('button', { name: 'Add mark' }).click()

  expect(submissions).toEqual([])

  await page.getByRole('button', { name: /Complete/ }).click()

  await expect(page.getByRole('button', { name: /Retry save/ })).toBeVisible()
  await expect(page.getByText('1 mistake')).toBeVisible()
  await expect(preview).toHaveCount(0)
  expect(submissions).toEqual([
    {
      edition: passage.edition,
      page: passage.page,
      first_aayah: passage.first_aayah,
      last_aayah: passage.last_aayah,
      start_date: passage.start_date,
      scheduled_date: '2026-12-21',
      completed_date: '2026-12-21',
      user_id: expect.any(String),
      mistakes: 1,
      marks: [{ ref: '2:2:1', kind: 'Mistake' }],
    },
  ])
})
