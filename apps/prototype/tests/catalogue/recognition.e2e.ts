import { expect, test, type Page } from '@playwright/test'
import page291 from '../../public/qul-1405h/p291.json'

const references = page291.lines.flatMap((line) =>
  line.tokens.map((token) => token.ref).filter(Boolean),
)

const story = './iframe.html?id=recitation-book--recognition&viewMode=story'

async function colourPage(
  page: Page,
  colours: Readonly<Record<string, string>>,
  backgrounds = ['#c2efcd', '#ffe4af', '#ffacac'],
) {
  const sheet = page.getByRole('region', { name: 'QUL page 291' })
  const words = sheet.getByRole('button')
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
      section[aria-label="QUL page 291"]::before {
        display: block; content: "Al-Isra · Juz 15"; height: 110px;
      }
      section[aria-label="QUL page 291"]::after {
        display: block; content: "291"; height: 60px; text-align: right;
      }
    `,
  })
}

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
  const sheet = page.getByRole('region', { name: 'QUL page 291' })
  const word = sheet.getByRole('button').nth(references.indexOf('17:94:7'))

  await word.evaluate((element) =>
    element.setAttribute(
      'style',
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
  const first = sheet.getByRole('button').first()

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
