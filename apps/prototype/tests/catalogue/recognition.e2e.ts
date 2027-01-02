import { expect, test, type Page } from '@playwright/test'
import page291 from '../../public/qul-1405h/p291.json'
import { getMushafWords } from '../reading-navigation'

const references = page291.lines.flatMap((line) =>
  line.tokens.map((token) => token.ref).filter(Boolean),
)

const story =
  './iframe.html?id=hifz-revision-planner--recognition&viewMode=story'

async function colourPage(
  page: Page,
  colours: Readonly<Record<string, string>>,
  backgrounds = ['#c2efcd', '#ffe4af', '#ffacac'],
) {
  await page.getByRole('spinbutton', { name: 'Page number' }).fill('291')
  const sheet = page.getByRole('region', { name: 'Reference page 291' })
  const words = getMushafWords(sheet)
  await expect(words).toHaveCount(references.length)

  await words.evaluateAll(
    (elements, { references, colours, backgrounds }) => {
      elements.forEach((word, index) => {
        const ref = references[index]
        const colour = ref && colours[ref]
        const history = backgrounds[index % backgrounds.length]
        word.setAttribute(
          'style',
          `color: ${colour || 'black'}; background: ${history}`,
        )
      })
    },
    { references, colours, backgrounds },
  )

  return sheet
}

async function capturePage(...args: Parameters<typeof colourPage>) {
  const sheet = await colourPage(...args)

  return sheet.screenshot()
}

async function captureFullPage(
  page: Page,
  colours: Readonly<Record<string, string>>,
) {
  const sheet = await colourPage(page, colours, ['#f7f7ed', '#edffcb'])

  return sheet.screenshot({
    style: `
      section[aria-label="Reference page 291"]::before {
        display: block; content: "Al-Isra · Juz 15"; height: 110px;
      }
      section[aria-label="Reference page 291"]::after {
        display: block; content: "291"; height: 60px; text-align: right;
      }
    `,
  })
}

test('reads 287 from the footer and rechecks both end words after a page correction', async ({
  page,
}) => {
  await page.goto(story)
  await page.getByRole('spinbutton', { name: 'Page number' }).fill('287')
  const sheet = page.getByRole('region', { name: 'Reference page 287' })
  const words = getMushafWords(sheet)

  await words
    .first()
    .evaluate((word) => word.setAttribute('style', 'color: #875029'))

  await words
    .last()
    .evaluate((word) => word.setAttribute('style', 'color: #d51932'))

  const buffer = await sheet.screenshot({
    style: `
      section[aria-label="Reference page 287"]::before {
        display: block; content: "Al-Isra"; height: 100px;
      }
      section[aria-label="Reference page 287"]::after {
        display: block; content: "287"; font: 18px Arial; text-align: right;
        padding: 48px 32px 80px;
      }
    `,
  })

  await page.reload()
  const number = page.getByRole('spinbutton', { name: 'Page number' })
  await expect(number).toHaveValue('')

  await page.getByLabel('Screenshot', { exact: true }).setInputFiles({
    name: 'page-287.png',
    mimeType: 'image/png',
    buffer,
  })

  await expect(number).toHaveValue('287')
  const marks = page.getByRole('listitem')
  const expected = ['Peek · 17:50:1', 'Mistake · 17:58:18']

  await expect(marks).toHaveText(expected)

  await number.fill('605')

  await expect(marks).toHaveCount(0)
  await expect(sheet).toHaveCount(0)

  await number.fill('287')

  await expect(marks).toHaveText(expected)
})

test('opens page 604 from a pasted image and clears the detected number on discard', async ({
  page,
}) => {
  await page.goto(story)
  const number = page.getByRole('spinbutton', { name: 'Page number' })
  await expect(number).toHaveValue('')

  await page.evaluate(async () => {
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
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve),
    )

    if (!blob) throw new Error('Missing screenshot')

    const clipboardData = new DataTransfer()
    clipboardData.items.add(new File([blob], 'image.png', { type: blob.type }))
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData }))
  })

  await expect(number).toHaveValue('604')
  await expect(
    page.getByRole('region', { name: 'Page 604', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Discard image' }).click()

  await expect(number).toHaveValue('')
})

test('asks for a missing page number and checks the same screenshot after entry', async ({
  page,
}) => {
  await page.goto(story)
  const sheet = await colourPage(page, { '17:90:1': '#d51932' })
  const buffer = await sheet.screenshot({
    mask: [sheet.getByText('291', { exact: true })],
    maskColor: 'white',
  })

  await page.reload()
  const number = page.getByRole('spinbutton', { name: 'Page number' })

  await page.getByLabel('Screenshot', { exact: true }).setInputFiles({
    name: 'no-footer.png',
    mimeType: 'image/png',
    buffer,
  })

  await expect(number).toHaveValue('')
  await expect(page.getByRole('status')).toContainText(
    'Enter a page from 1 to 604',
  )

  await number.fill('291')

  await expect(page.getByRole('listitem')).toHaveText(['Mistake · 17:90:1'])
})

test('lists the five red mistakes and three brown peeks at their printed words over coloured history', async ({
  page,
}) => {
  await page.goto(story)
  const buffer = await capturePage(page, {
    '17:90:1': '#d51932',
    '17:91:4': '#875029',
    '17:92:2': '#d51932',
    '17:92:8': '#875029',
    '17:93:2': '#d51932',
    '17:93:16': '#d51932',
    '17:94:7': '#875029',
    '17:95:5': '#d51932',
  })

  await page
    .getByLabel('Screenshot', { exact: true })
    .setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer })

  await expect(
    page.getByRole('img', { name: 'Screenshot preview' }),
  ).toBeVisible()
  await expect(page.getByRole('listitem')).toHaveText([
    'Mistake · 17:90:1',
    'Peek · 17:91:4',
    'Mistake · 17:92:2',
    'Peek · 17:92:8',
    'Mistake · 17:93:2',
    'Mistake · 17:93:16',
    'Peek · 17:94:7',
    'Mistake · 17:95:5',
  ])
})

test('lists three light brown peeks and one coral mistake on a pale highlighted JPEG', async ({
  page,
}) => {
  await page.goto(story)
  const sheet = await colourPage(
    page,
    {
      '17:90:1': '#a47c62',
      '17:93:19': '#a47c62',
      '17:93:20': '#ec6965',
      '17:93:22': '#a47c62',
    },
    ['#faf8fa', '#f6f9ce'],
  )

  const buffer = await sheet.screenshot({ type: 'jpeg', quality: 90 })

  await page.getByLabel('Screenshot', { exact: true }).setInputFiles({
    name: 'light-ink.jpg',
    mimeType: 'image/jpeg',
    buffer,
  })

  await expect(page.getByRole('listitem')).toHaveText([
    'Peek · 17:90:1',
    'Peek · 17:93:19',
    'Mistake · 17:93:20',
    'Peek · 17:93:22',
  ])
})

test('keeps the muted brown peek and red mistake without counting neighbouring ink', async ({
  page,
}) => {
  await page.goto(story)
  const colours = { '17:90:1': '#a59185', '17:90:2': '#ec6965' }
  const sheet = await colourPage(page, colours, ['#faf8fa'])
  const words = getMushafWords(sheet)
  const peek = words.nth(references.indexOf('17:90:1'))
  const mistake = words.nth(references.indexOf('17:90:2'))

  await peek.evaluate((element) =>
    element.style.setProperty('box-shadow', 'inset 2px 0 black'),
  )

  await mistake.evaluate((element) =>
    element.style.setProperty(
      'background',
      'linear-gradient(#a47c62 0 0) right top / 2px 4px no-repeat #faf8fa',
    ),
  )

  const buffer = await sheet.screenshot()

  await page.getByLabel('Screenshot', { exact: true }).setInputFiles({
    name: 'overlap.png',
    mimeType: 'image/png',
    buffer,
  })

  await expect(page.getByRole('listitem')).toHaveText([
    'Peek · 17:90:1',
    'Mistake · 17:90:2',
  ])
})

test('lists only the pale orange word as tashkeel on a small JPEG with history gradients', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(story)
  const history = ['#fcd4d4', '#fbe5d6', '#fbf7d5', '#ebf9d4'].map(
    (colour) =>
      `radial-gradient(ellipse closest-side, ${colour} 60%, ${colour}cc 75%, ${colour}4d 90%, transparent)`,
  )

  const sheet = await colourPage(page, { '17:93:19': '#efbd68' }, history)
  const buffer = await sheet.screenshot({ type: 'jpeg', quality: 90 })

  await page.getByLabel('Screenshot', { exact: true }).setInputFiles({
    name: 'orange-on-history.jpg',
    mimeType: 'image/jpeg',
    buffer,
  })

  await expect(page.getByRole('listitem')).toHaveText(['Tashkeel · 17:93:19'])
})

test('locates marks across the full sheet between a chapter heading and page number', async ({
  page,
}) => {
  await page.goto(story)
  const buffer = await captureFullPage(page, {
    '17:87:1': '#d51932',
    '17:93:16': '#875029',
    '17:96:9': '#d51932',
  })

  await page.getByLabel('Screenshot', { exact: true }).setInputFiles({
    name: 'full-page.png',
    mimeType: 'image/png',
    buffer,
  })

  await expect(page.getByRole('listitem')).toHaveText([
    'Mistake · 17:87:1',
    'Peek · 17:93:16',
    'Mistake · 17:96:9',
  ])
})

test('locates the first and last marks below the Surah heading and Basmala on page 282', async ({
  page,
}) => {
  await page.goto(story)
  await page.getByRole('spinbutton', { name: 'Page number' }).fill('282')
  const sheet = page.getByRole('region', { name: 'Reference page 282' })
  const words = getMushafWords(sheet)

  await words
    .first()
    .evaluate((word) => word.style.setProperty('color', '#875029'))

  await words
    .last()
    .evaluate((word) => word.style.setProperty('color', '#d51932'))

  const buffer = await sheet.screenshot({
    style: `
      section[aria-label="Reference page 282"] {
        padding-block: 110px 60px;
      }
    `,
  })

  await page.getByLabel('Screenshot', { exact: true }).setInputFiles({
    name: 'surah-opening.png',
    mimeType: 'image/png',
    buffer,
  })

  await expect(page.getByRole('listitem')).toHaveText([
    'Peek · 17:1:1',
    'Mistake · 17:7:23',
  ])
})

test.describe('high-resolution phone screenshot', () => {
  test.use({
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 3,
    isMobile: true,
  })

  test('reports successful alignment with no coloured marks on a full page with only history', async ({
    page,
  }) => {
    await page.goto(story)
    const buffer = await captureFullPage(page, {})

    await page.getByLabel('Screenshot', { exact: true }).setInputFiles({
      name: 'history.png',
      mimeType: 'image/png',
      buffer,
    })

    await expect(page.getByRole('status')).toHaveText(
      'Page aligned. No coloured marks detected.',
    )
    await expect(page.getByRole('listitem')).toHaveCount(0)
  })
})

test('finds an orange tashkeel mark on a reduced page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(story)
  await page.getByRole('spinbutton', { name: 'Page number' }).fill('291')
  const sheet = page.getByRole('region', { name: 'Reference page 291' })
  const word = getMushafWords(sheet).nth(references.indexOf('17:94:7'))

  await word.evaluate((element) =>
    element.setAttribute(
      'style',
      // impeccable-disable-next-line gradient-text -- Only the upper part of the glyph is orange to simulate a Tashkeel mark.
      'background:linear-gradient(#ed830c 35%,black 35%);background-clip:text;color:transparent',
    ),
  )

  const buffer = await sheet.screenshot()

  await page
    .getByLabel('Screenshot', { exact: true })
    .setInputFiles({ name: 'orange.png', mimeType: 'image/png', buffer })

  await expect(page.getByRole('listitem')).toHaveText(['Tashkeel · 17:94:7'])
})

test('rejects a proportional centre crop and lets the learner toggle a manual mistake', async ({
  page,
}) => {
  await page.goto(story)
  const sheet = await colourPage(page, { '17:90:1': '#d51932' })
  await sheet.scrollIntoViewIfNeeded()
  const box = await sheet.boundingBox()

  if (!box) throw new Error('Missing page')

  const buffer = await page.screenshot({
    clip: {
      x: box.x + box.width / 10,
      y: box.y + box.height / 10,
      width: box.width * 0.8,
      height: box.height * 0.8,
    },
  })
  const first = getMushafWords(sheet).first()

  await page
    .getByLabel('Screenshot', { exact: true })
    .setInputFiles({ name: 'crop.png', mimeType: 'image/png', buffer })

  await expect(page.getByRole('status')).toContainText('Cannot align')
  await expect(page.getByRole('listitem')).toHaveCount(0)

  await first.click()

  await expect(page.getByRole('listitem')).toHaveText(['Mistake · 17:87:1'])

  await first.click()

  await expect(page.getByRole('listitem')).toHaveCount(0)
})

async function getStorage(page: Page) {
  return page.evaluate(async () => ({
    local: { ...localStorage },
    session: { ...sessionStorage },
    databases: await indexedDB.databases(),
    caches: await caches.keys(),
  }))
}

test('keeps selection local and clears pixels and results on cancel, discard and page exit', async ({
  page,
}) => {
  await page.goto(story)
  const buffer = await capturePage(page, { '17:90:1': '#d51932' })
  const picker = page.getByLabel('Screenshot', { exact: true })
  const preview = page.getByRole('img', {
    name: 'Screenshot preview',
    includeHidden: true,
  })
  const storage = await getStorage(page)
  const requests: string[] = []
  const logs: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  page.on('console', (message) => logs.push(message.type()))

  for (const action of ['cancel', 'discard', 'exit']) {
    await picker.setInputFiles({
      name: 'local.png',
      mimeType: 'image/png',
      buffer,
    })
    await expect(page.getByRole('listitem')).toHaveText(['Mistake · 17:90:1'])
    await expect(picker).toHaveValue('')

    if (action === 'cancel') await picker.dispatchEvent('cancel')
    if (action === 'discard')
      await page.getByRole('button', { name: 'Discard image' }).click()
    if (action === 'exit')
      await page.evaluate(() =>
        window.dispatchEvent(new PageTransitionEvent('pagehide')),
      )

    await expect(preview).toBeHidden()
    await expect(preview).toHaveJSProperty('width', 0)
    await expect(page.getByRole('listitem')).toHaveCount(0)
  }

  expect(requests).toEqual([])
  expect(logs).toEqual([])
  expect(await getStorage(page)).toEqual(storage)
})

test('clears the previous preview and offers manual entry for an unreadable replacement', async ({
  page,
}) => {
  await page.goto(story)
  const buffer = await capturePage(page, { '17:90:1': '#d51932' })
  const picker = page.getByLabel('Screenshot', { exact: true })
  const preview = page.getByRole('img', { name: 'Screenshot preview' })

  await picker.setInputFiles({
    name: 'local.png',
    mimeType: 'image/png',
    buffer,
  })
  await expect(preview).toBeVisible()

  await picker.setInputFiles({
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from('broken'),
  })

  await expect(page.getByRole('status')).toContainText('Enter marks manually')
  await expect(preview).toBeHidden()
  await expect(page.getByRole('listitem')).toHaveCount(0)
})

test('distinguishes red lettering from black lettering on deep red history', async ({
  page,
}) => {
  await page.goto(story)
  const buffer = await capturePage(page, { '17:87:1': '#d51932' }, ['#ff6060'])

  await page
    .getByLabel('Screenshot', { exact: true })
    .setInputFiles({ name: 'history.png', mimeType: 'image/png', buffer })

  await expect(page.getByRole('listitem')).toHaveText(['Mistake · 17:87:1'])
})
