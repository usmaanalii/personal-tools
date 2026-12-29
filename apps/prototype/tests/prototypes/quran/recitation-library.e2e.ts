import { expect, test } from '@playwright/test'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'

test('loads and refreshes the selected reference and preserves scroll through player dismissal', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )

  await page.goto('./recitation-library/?ref=2:255')
  const selected = page.getByRole('button', {
    name: '255, 3 recordings',
    pressed: true,
  })

  await expect(selected).toBeVisible()

  await page.reload()

  await expect(selected).toBeVisible()

  await page.setViewportSize({ width: 320, height: 540 })
  await page.getByRole('button', { name: 'Play Sample A' }).click()
  const open = page.getByRole('button', { name: /Open player/ })
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 90))
  const before = await page.evaluate(() => window.scrollY)

  expect(before).toBeGreaterThan(0)

  await open.click()
  await page.getByRole('button', { name: 'Collapse player' }).click()

  await expect(open).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(before)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
  expect(
    requests.filter((url) => /\.onnx|\.tflite|\/models?\//i.test(url)),
  ).toEqual([])
})

test('restores an edited YouTube start, range and renamed reciter in a fresh profile without stale matches', async ({
  page,
  browser,
}) => {
  const route = '**/quran-reader/v3/chapters'
  await page.route(route, (request) =>
    request.fulfill({ json: { items: chapters } }),
  )

  await page.goto('./recitation-library/?ref=2:258')
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await button('Add a link').click({ timeout: 5000 })
  await page.getByLabel('HTTPS link').fill('https://youtu.be/abcdefghijk')
  await page.getByLabel('Reciter').fill('Sample reader')
  await page.getByLabel('YouTube start in seconds').fill('65')
  await page.getByLabel('Last aayah').fill('260')

  await button('Preview').click()

  await expect(page.getByRole('status')).toContainText('Al-Baqarah · 2:258–260')
  await expect(button('Save link')).toBeDisabled()
  await expect(
    page.getByRole('dialog').getByText(/clearing website data/i),
  ).toBeVisible()

  await button('Check recovery').click()
  await button('Save link').click()
  const source = page.getByRole('link', { name: 'Open source' })
  const href = 'https://youtu.be/abcdefghijk?t=65s'
  await expect(source).toHaveAttribute('href', href)

  await page.reload()
  await expect(source).toHaveAttribute('href', href)
  await button('Edit link').click()
  await page.getByLabel('First aayah').fill('259')
  await page.getByLabel('Reciter (optional)').fill('Sample editor')
  await button('Preview').click()
  await button('Check recovery').click()
  await button('Save link').click()

  await expect(button('Sample editor 1 recording')).toBeFocused()

  await button('Reciters').click()

  await expect(button('258, 0 recordings')).toBeVisible()
  await expect(button('260, 1 recording')).toBeVisible()

  await button('259, 1 recording').click()
  await button('Reciters').click()
  await button('Sample editor 1 recording').click()
  await button('Edit link').click()
  await page.getByLabel('Reciter (optional)').fill('Updated reader')
  await button('Preview').click()
  await button('Check recovery').click()
  await button('Save link').click()

  await expect(button('Updated reader 1 recording')).toBeFocused()
  await expect(source).toHaveAttribute('href', href)

  const download = page.waitForEvent('download')
  await button('Export links').click()
  const file = await (await download).path()
  const fresh = await browser.newPage()
  await fresh.route(route, (request) =>
    request.fulfill({ json: { items: chapters } }),
  )

  await fresh.goto(page.url())
  await fresh.locator('summary').filter({ hasText: 'Restore links' }).click()
  await fresh.getByLabel('Restore links').setInputFiles(file)
  await expect(fresh.getByText('Updated reader')).toBeVisible()
  await fresh.reload()

  await expect(
    fresh.getByRole('link', { name: 'Open source' }),
  ).toHaveAttribute('href', href)
  await expect(fresh.getByText('2:259–260')).toBeVisible()
  await expect(
    fresh.getByRole('button', { name: '258, 0 recordings' }),
  ).toBeVisible()
  await fresh.close()
})

test('keeps the trim track still as a drag excludes and restores passage markers', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )

  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })

  await page.goto('./recitation-library/?ref=2:261')
  await button('Add a recording').click()
  await page
    .getByLabel('From Files')
    .setInputFiles('tests/prototypes/quran/rumble.m4a')
  await page.getByLabel('Start (mm:ss)').fill('00:02')
  await button('Add passage').click()
  await button('Add another passage').click()
  await page.getByLabel('Start (mm:ss)').fill('00:07')
  await button('Add passage').click()
  await button('Save recording').click()
  await button('Clean up audio').click()
  await button('Edited preview').click()
  await page.getByLabel(/I reviewed/).check()

  const track = page.getByRole('slider', { name: 'Trim start' })
  const warnings = page.getByRole('status').getByText(/Outside trim/)
  const box = await track.boundingBox()

  if (!box) throw new Error('Trim start is unavailable')

  const x = box.x + box.height / 2
  const y = box.y + box.height / 2
  const travel = box.width - box.height

  await page.mouse.move(x, y)
  await page.mouse.down()

  for (const { fraction, count } of [
    { fraction: 0.25, count: 1 },
    { fraction: 0.75, count: 2 },
    { fraction: 0, count: 0 },
  ]) {
    await page.mouse.move(x + travel * fraction, y, { steps: 8 })

    await expect(warnings).toHaveCount(count)
    expect((await track.boundingBox())?.y).toBe(box.y)
  }

  await page.mouse.up()
})

test('plays the accepted clip after reload and restores the original marker on undo', async ({
  page,
}) => {
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )

  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: true })

  await page.goto('./recitation-library/?ref=2:261')
  await button('Add a recording').click()
  await page
    .getByLabel('From Files')
    .setInputFiles('tests/prototypes/quran/tone.m4a')
  await page.getByLabel('Start (mm:ss)').fill('05:10')
  await button('Add passage').click()
  await button('Add another passage').click()
  await page.getByLabel('Start (mm:ss)').fill('00:12')
  await button('Add passage').click()
  await button('Save recording').click()

  await button('Clean up audio').click()
  await page.getByLabel('Start (mm:ss)').fill('05:07.5')
  await page.getByLabel('End (mm:ss)').fill('05:18')
  await page.getByLabel(/Reduce low/).check()
  await button('Edited preview').click()
  await page.getByLabel(/I reviewed/).check()
  await button('Keep edit').click()
  await expect(button('Edit cleanup')).toBeVisible()
  await page.reload()
  await expect(page.getByText('2:261 · 0:12 · Outside trim')).toBeVisible()
  await expect(page.getByText('2:261 · 0:02')).toBeVisible()
  await button('Play tone.m4a').click()

  await expect(button(/Open player for tone.m4a.*\/ 0:10/)).toBeVisible()
  await button(/Open player/).click()
  await expect(button(/Jump to 2:261.*0:02/)).toBeEnabled()
  await button('Collapse player').click()

  await button('Edit cleanup').click()
  await button('Restore original').click()
  await expect(button('Clean up audio')).toBeVisible()
  await page.reload()
  await button('Play tone.m4a').click()
  await button(/Open player/).click()

  await expect(button(/Jump to 2:261.*5:10/)).toBeEnabled()
})

test('offers a 44px surah picker at 320px and keeps a generic bookmark unchanged after cancelling an edit', async ({
  page,
}) => {
  const url = 'https://example.org/listen?part=2#track'
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )

  await page.setViewportSize({ width: 320, height: 540 })
  await page.goto('./recitation-library/?ref=2:258')
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await button('Add a link').click()
  const picker = page.getByRole('combobox', { name: 'Surah' })

  expect((await picker.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )

  await picker.selectOption('1')
  await page.getByLabel('First aayah').fill('1')
  await page.getByLabel('Last aayah').fill('7')
  await page.getByLabel('HTTPS link').fill(url)
  await button('Preview').click()
  await button('Check recovery').click()
  await button('Save link').click()
  await button('Edit link').click()
  await page.getByLabel('Last aayah').fill('2')
  await button('Cancel').click()
  await page.reload()

  await expect(page.getByRole('link', { name: 'Open source' })).toHaveAttribute(
    'href',
    url,
  )
  await expect(page.getByText('1:1–7')).toBeVisible()
})

test('keeps the draft and reports insufficient storage without adding a result', async ({
  page,
}) => {
  const url = 'https://example.org/sample'
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'storage', {
      value: { estimate: async () => ({ quota: 1024, usage: 1024 }) },
    })
  })

  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )

  await page.goto('./recitation-library/?ref=2:258')
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await button('Add a link').click()
  await page.getByLabel('HTTPS link').fill(url)
  await button('Preview').click()
  await button('Check recovery').click()

  await button('Save link').click()

  await expect(page.getByRole('alert')).toContainText('Not enough space')
  await expect(page.getByLabel('HTTPS link')).toHaveValue(url)

  await button('Cancel').click()
  await page.reload()

  await expect(button('258, 0 recordings')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open source' })).toHaveCount(0)
})

test('reopens a memo across a gap and jumps on the original timeline', async ({
  page,
}) => {
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )

  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: true })
  await page.goto('./recitation-library/?ref=2:253')
  await button('Add a recording').click()
  await page
    .getByLabel('From Files')
    .setInputFiles('tests/prototypes/quran/tone.m4a')
  await page.getByLabel('Last aayah').fill('257')
  await button('Add passage').click()
  await button('Add another passage').click()
  await page.getByLabel('First aayah').fill('260')
  await page.getByLabel('Last aayah').fill('262')
  await page.getByLabel('Start (mm:ss)').fill('05:10')
  await button('Add passage').click()
  await button('Save recording').click()

  await expect(button('Play tone.m4a')).toBeVisible()
  await page.goto('./recitation-library/?ref=2:255')
  await page.reload()
  await expect(button('Play tone.m4a')).toBeVisible()
  await page.getByLabel('Jump to aayah').fill('261')
  await button('Go').click()

  await expect(button('259, 0 recordings')).toBeVisible()
  await button('Play tone.m4a').click()
  await expect(button(/Open player for tone.m4a.*0:0[0-3] /)).toBeVisible()
  await button(/Open player for tone.m4a/).click()
  await button(/Jump to 2:260–262/).click()

  await expect(page.getByRole('slider', { name: 'Seek' })).toHaveAttribute(
    'aria-valuetext',
    /5:1[1-4]/,
  )
})

test('restores a private marker backup with the original M4A in a fresh profile', async ({
  page,
  browser,
}) => {
  const fresh = await browser.newPage()
  const file = 'tests/prototypes/quran/tone.m4a'

  for (const profile of [page, fresh]) {
    await profile.route('**/quran-reader/v3/chapters', (route) =>
      route.fulfill({ json: { items: chapters } }),
    )
    await profile.goto('./recitation-library/?ref=2:261')
    await profile.getByRole('button', { name: 'Add a recording' }).click()
    await profile.getByLabel('From Files').setInputFiles(file)
  }

  await page.getByLabel('Place').fill('Example Hall')
  await page.getByLabel('Start (mm:ss)').fill('05:10')
  await page.getByRole('button', { name: 'Add passage' }).click()
  await page.getByRole('button', { name: 'Save recording' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export markers' }).click()
  const backup = await (await download).path()

  await expect(fresh.getByLabel('Restore markers')).toBeEnabled()
  await fresh.getByLabel('Restore markers').setInputFiles(backup)
  await expect(fresh.getByLabel('Place')).toHaveValue('Example Hall')
  await fresh.getByRole('button', { name: 'Save recording' }).click()
  await expect(
    fresh.getByRole('button', { name: 'Play tone.m4a' }),
  ).toBeVisible()
  await fresh.reload()
  await fresh.getByRole('button', { name: 'Play tone.m4a' }).click()
  await fresh.getByRole('button', { name: /Open player/ }).click()

  await expect(
    fresh.getByRole('button', { name: /Jump to 2:261.*5:10/ }),
  ).toBeEnabled()
  await fresh.close()
})

test('focuses the renamed reciter without unrelated samples and fits the long name in both players after reload', async ({
  page,
}) => {
  const name = 'SyntheticReader'.repeat(5)
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await page.route('**/quran-reader/v3/chapters', (route) =>
    route.fulfill({ json: { items: chapters } }),
  )

  await page.goto('./recitation-library/?ref=2:255')
  await button('Add a recording').click()
  await page
    .getByLabel('From Files')
    .setInputFiles('tests/prototypes/quran/rumble.m4a')
  await page.getByLabel('Start (mm:ss)').fill('00:01')
  await button('Add passage').click()
  await button('Add another passage').click()
  await page.getByLabel('Start (mm:ss)').fill('00:07')
  await button('Add passage').click()
  await button('Add another passage').click()
  await page.getByRole('combobox', { name: 'Surah' }).selectOption('1')
  await page.getByLabel('First aayah').fill('1')
  await page.getByLabel('Last aayah').fill('1')
  await button('Add passage').click()
  await button('Save recording').click()
  await button('Reciters').click()
  const unknown = button('Unknown reciter 1 recording')
  await unknown.click()

  await expect(page.getByRole('heading', { level: 3 })).toHaveText([
    'Al-Fātiḥah · 1 recording',
    'Al-Baqarah · 1 recording',
  ])

  await button('Edit recording').first().click()
  await page.getByLabel('Reciter (optional)').fill(name)
  await button('Save recording').click()

  await expect(button(`${name} 1 recording`)).toHaveAttribute(
    'aria-expanded',
    'true',
  )
  await expect(button(`${name} 1 recording`)).toBeFocused()
  await expect(
    page.getByRole('button', { name: /^Play Sample [ABC]$/ }),
  ).toHaveCount(0)
  await expect(button(`Play ${name}`).first()).toBeVisible()

  await page.reload()
  await button('Reciters').click()

  await expect(button(`${name} 1 recording`)).toBeVisible()
  await expect(unknown).toHaveCount(0)

  await button(`${name} 1 recording`).click()

  await expect(page.getByText('2:255 · 0:07')).toBeVisible()
  await expect(page.getByText('2:255 · 0:01')).toBeVisible()

  await button(`Play ${name}`).first().click()

  await expect(button('Pause')).toBeVisible()
  const player = page.getByRole('button', { name: /Open player/ })
  expect(
    await player.evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    ),
  ).toBe(0)

  await player.click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    ),
  ).toBe(0)

  await button('Collapse player').click()
  await button('Reciters').click()
  await button('Edit recording').click()
  const renamed = 'Sample Reader With A Very Long Display Name'
  await page.getByLabel('Reciter (optional)').fill(renamed)
  await button('Save recording').click()

  await expect(button(`${renamed} 1 recording`)).toBeFocused()
  await expect(
    page.getByRole('button', { name: /Sample [ABC]\b/ }),
  ).toHaveCount(0)
})
