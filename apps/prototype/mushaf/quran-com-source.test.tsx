import { readFileSync } from 'node:fs'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { server } from '../src/test-server'
import {
  getQulAssetUrl,
  fontIntegrity,
  buildFontResponse,
} from '../src/features/mushaf/mushaf.test-data'
import {
  makePageOneResponse,
  makeRetainedPageOne,
} from '../src/features/mushaf/quran-foundation.test-data'
import MushafLab from './mushaf-lab'

const getQuranComAssetUrl = (file: string) =>
  new URL(
    `${import.meta.env.BASE_URL}quran-com-mushaf/${file}`,
    window.location.origin,
  ).href
const pageFont = new Uint8Array(readFileSync('public/qul/p1.woff2')).buffer
const fixtureFontDigest = 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo='

function servePageOne(onTestFinished: (callback: () => void) => void) {
  server.use(
    http.get(getQuranComAssetUrl('page-1.json'), () =>
      HttpResponse.json(makePageOneResponse()),
    ),
    http.get(getQuranComAssetUrl('page-1.woff2'), () =>
      HttpResponse.arrayBuffer(pageFont),
    ),
  )
  vi.stubGlobal(
    'FontFace',
    class {
      constructor(readonly family: string) {}

      async load() {
        return this
      }
    },
  )
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: new Set<FontFace>(),
  })
  onTestFinished(() => {
    cleanup()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })
}

const editionApi = 'https://edge.example/functions/v1/quran-com-mushaf/pages'
const editionFonts = 'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2'

function mockEditionAndSetLocation(
  onTestFinished: (callback: () => void) => void,
  { initialPage }: { initialPage: number },
) {
  const original = window.location.href
  const direct = new URL(original)
  const canvas = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(null)

  direct.searchParams.set('page', String(initialPage))
  window.history.replaceState(null, '', direct)
  vi.stubEnv('VITE_QURAN_COM_MUSHAF_HOSTED_URL', `${editionApi}/1`)
  servePageOne(onTestFinished)
  onTestFinished(() => {
    canvas.mockRestore()
    window.history.replaceState(null, '', original)
    vi.unstubAllEnvs()
  })
  server.use(
    http.get(`${editionApi}/:page`, ({ params }) =>
      HttpResponse.json({
        ...makeRetainedPageOne('كَلِمَةٌ'),
        number: Number(params.page),
        fontSha256: fixtureFontDigest,
      }),
    ),
    http.get(`${editionFonts}/:file`, () => HttpResponse.arrayBuffer(pageFont)),
  )
}

it('shows the selected word and restores focus when the reader closes its details', async ({
  onTestFinished,
}) => {
  const user = userEvent.setup()
  const response = makePageOneResponse()
  const first = response.verses[0]?.words[0]?.text_qpc_hafs ?? ''
  servePageOne(onTestFinished)
  render(<MushafLab defaultSource="quran-com" />)
  const region = await screen.findByRole('region', { name: 'Mushaf page 1' })
  const words = within(region).getAllByRole('button')

  words[0]?.focus()
  await user.keyboard('{Enter}')

  expect(words).toHaveLength(29)
  expect(words[0]).toHaveAccessibleName(first)
  expect(within(region).getAllByRole('button', { pressed: true })).toEqual(
    words.slice(0, 1),
  )
  const details = screen.getByRole('region', { name: 'Selected word' })
  expect(within(details).getByText(first)).toHaveAttribute('lang', 'ar')
  expect(within(details).getByText('1:1:1')).toBeVisible()

  await user.click(
    within(details).getByRole('button', { name: 'Close word details' }),
  )

  expect(details).not.toBeInTheDocument()
  expect(words[0]).toHaveFocus()
  expect(words[0]).toHaveAttribute('aria-pressed', 'false')
})

it('shows the canonical word reference when a word is selected on hosted page 1', async ({
  onTestFinished,
}) => {
  const user = userEvent.setup()
  const reference = '1:1:1'

  mockEditionAndSetLocation(onTestFinished, { initialPage: 1 })

  render(<MushafLab defaultSource="quran-com" />)

  const page = await screen.findByRole('region', { name: 'Mushaf page 1' })
  const [firstWord] = within(page).getAllByRole('button', { name: 'كَلِمَةٌ' })
  if (!firstWord) throw new Error('The hosted page has no selectable words')

  await user.click(firstWord)

  expect(
    within(screen.getByRole('region', { name: 'Selected word' })).getByText(
      reference,
    ),
  ).toBeVisible()
})

it('shows a load error when the hosted setting points to the retired page-one URL', async ({
  onTestFinished,
}) => {
  const hostedUrl = 'https://edge.example/functions/v1/quran-com-mushaf/page-1'

  servePageOne(onTestFinished)
  vi.stubEnv('VITE_QURAN_COM_MUSHAF_HOSTED_URL', hostedUrl)
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  server.use(
    http.get(hostedUrl, () => new HttpResponse(null, { status: 404 })),
    http.get(`${editionApi}/1`, () =>
      HttpResponse.json({
        ...makeRetainedPageOne('رَبّ'),
        number: 1,
        fontSha256: fixtureFontDigest,
      }),
    ),
    http.get(
      'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2/p1.woff2',
      () => HttpResponse.arrayBuffer(pageFont),
    ),
  )

  render(<MushafLab defaultSource="quran-com" />)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Mushaf page 1 could not be loaded.',
  )
})

it('opens the requested page from its link and exposes that page’s word reference', async ({
  onTestFinished,
}) => {
  const number = 302
  const reference = '18:75:1'
  const arabic = 'قَالَ'

  mockEditionAndSetLocation(onTestFinished, { initialPage: number })
  server.use(
    http.get(`${editionApi}/${number}`, () =>
      HttpResponse.json({
        number,
        fontSha256: fixtureFontDigest,
        lines: [
          {
            number: 1,
            tokens: [{ kind: 'word', glyph: 'X', arabic, reference }],
          },
        ],
      }),
    ),
  )
  const user = userEvent.setup()
  render(<MushafLab defaultSource="quran-com" />)

  const page = await screen.findByRole('region', {
    name: `Mushaf page ${number}`,
  })
  await user.click(within(page).getByRole('button', { name: arabic }))

  expect(
    within(screen.getByRole('region', { name: 'Selected word' })).getByText(
      reference,
    ),
  ).toBeVisible()
})

it('keeps words hidden behind a load error for a mismatched font and displays them on retry', async ({
  onTestFinished,
}) => {
  const user = userEvent.setup()
  servePageOne(onTestFinished)
  server.use(
    http.get(
      getQuranComAssetUrl('page-1.woff2'),
      () => HttpResponse.arrayBuffer(new ArrayBuffer(4)),
      { once: true },
    ),
  )
  render(<MushafLab defaultSource="quran-com" />)

  expect(screen.getByRole('status')).toHaveTextContent('Loading Mushaf page 1')

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Mushaf page 1 could not be loaded',
  )
  expect(
    screen.queryByRole('region', { name: 'Mushaf page 1' }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Retry' }))

  expect(
    await screen.findByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toHaveFocus()
})

it('keeps an edition page hidden when the font bytes do not match the page', async ({
  onTestFinished,
}) => {
  const page = 302

  mockEditionAndSetLocation(onTestFinished, { initialPage: page })
  server.use(
    http.get(`${editionFonts}/p${page}.woff2`, () =>
      HttpResponse.arrayBuffer(new ArrayBuffer(4)),
    ),
  )
  render(<MushafLab defaultSource="quran-com" />)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    `Mushaf page ${page} could not be loaded`,
  )
  expect(
    screen.queryByRole('region', { name: `Mushaf page ${page}` }),
  ).not.toBeInTheDocument()
})

it('moves from the penultimate page to the last page and updates the shareable URL', async ({
  onTestFinished,
}) => {
  const last = 604

  mockEditionAndSetLocation(onTestFinished, { initialPage: last - 1 })
  const user = userEvent.setup()
  render(<MushafLab defaultSource="quran-com" />)
  const page = await screen.findByRole('region', {
    name: `Mushaf page ${last - 1}`,
  })

  const [first] = within(page).getAllByRole('button')
  if (!first) throw new Error('The test page requires a selectable word')

  await user.click(first)
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  await user.click(screen.getByRole('button', { name: 'Next page' }))

  expect(
    await screen.findByRole('region', { name: `Mushaf page ${last}` }),
  ).toBeVisible()
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  expect(
    screen.queryByRole('region', { name: 'Selected word' }),
  ).not.toBeInTheDocument()
  expect(new URL(window.location.href).searchParams.get('page')).toBe(
    String(last),
  )
})

it('shows the surah heading and basmallah before the first selectable word', async ({
  onTestFinished,
}) => {
  const number = 2
  const arabic = 'ذَٰلِكَ'

  mockEditionAndSetLocation(onTestFinished, { initialPage: number })
  server.use(
    http.get(`${editionApi}/${number}`, () =>
      HttpResponse.json({
        number,
        fontSha256: fixtureFontDigest,
        decorations: [
          { number: 1, kind: 'heading', arabic: 'البقرة' },
          { number: 2, kind: 'basmallah' },
        ],
        lines: [
          {
            number: 3,
            tokens: [{ kind: 'word', glyph: 'X', arabic, reference: '2:2:1' }],
          },
        ],
      }),
    ),
  )
  render(<MushafLab defaultSource="quran-com" />)

  const page = within(
    await screen.findByRole('region', { name: `Mushaf page ${number}` }),
  )
  const heading = page.getByRole('heading', { name: /البقرة/ })
  const basmallah = page.getByText(/^بِسْمِ/)
  const word = page.getByRole('button', { name: arabic })

  expect(
    heading.compareDocumentPosition(basmallah) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    basmallah.compareDocumentPosition(word) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

it('jumps directly to the page number entered by the reader', async ({
  onTestFinished,
}) => {
  const target = 302
  const user = userEvent.setup()

  mockEditionAndSetLocation(onTestFinished, { initialPage: 1 })
  render(<MushafLab defaultSource="quran-com" />)
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  const input = screen.getByRole('spinbutton', { name: 'Page number' })

  await user.clear(input)
  await user.type(input, String(target))
  await user.click(screen.getByRole('button', { name: 'Go' }))

  expect(
    await screen.findByRole('region', { name: `Mushaf page ${target}` }),
  ).toBeVisible()
  expect(new URL(window.location.href).searchParams.get('page')).toBe(
    String(target),
  )
})

it('shows a retryable error when a word has no readable Arabic', async ({
  onTestFinished,
}) => {
  const response = makePageOneResponse()
  const [firstVerse, ...remainingVerses] = response.verses
  const [firstWord, ...remainingWords] = firstVerse?.words ?? []
  if (!firstWord || !firstVerse)
    throw new Error('The fixture requires a first word')
  servePageOne(onTestFinished)
  server.use(
    http.get(getQuranComAssetUrl('page-1.json'), () =>
      HttpResponse.json({
        ...response,
        verses: [
          {
            ...firstVerse,
            words: [
              { ...firstWord, text_qpc_hafs: firstWord.code_v2 },
              ...remainingWords,
            ],
          },
          ...remainingVerses,
        ],
      }),
    ),
  )
  render(<MushafLab defaultSource="quran-com" />)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Mushaf page 1 could not be loaded',
  )
  expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible()
  expect(
    screen.queryByRole('region', { name: 'Mushaf page 1' }),
  ).not.toBeInTheDocument()
})

it('rejects a numbered page with a noncanonical word reference', async ({
  onTestFinished,
}) => {
  const number = 302
  mockEditionAndSetLocation(onTestFinished, { initialPage: number })
  server.use(
    http.get(`${editionApi}/${number}`, () =>
      HttpResponse.json({
        number,
        fontSha256: fixtureFontDigest,
        lines: [
          {
            number: 1,
            tokens: [
              {
                kind: 'word',
                glyph: 'X',
                arabic: 'كَلِمَةٌ',
                reference: '18:75:0',
              },
            ],
          },
        ],
      }),
    ),
  )
  render(<MushafLab defaultSource="quran-com" />)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Mushaf page 302 could not be loaded',
  )
  expect(screen.queryByRole('button', { name: 'كَلِمَةٌ' })).not.toBeInTheDocument()
})

it('preserves a supported page and keeps a delayed Quran.com response out of Tarteel', async ({
  onTestFinished,
}) => {
  const user = userEvent.setup()
  const number = 2
  const foundationWord = 'كَلِمَةٌ'
  const tarteelWord = 'بِسۡمِ'
  const pending = Promise.withResolvers<void>()
  const requested = Promise.withResolvers<void>()
  mockEditionAndSetLocation(onTestFinished, { initialPage: number })
  server.use(
    http.get(getQulAssetUrl(`p${number}.json`), () =>
      HttpResponse.json({
        page: number,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: true,
            tokens: [{ glyph: '', ref: '2:1:1', text: tarteelWord }],
          },
        ],
      }),
    ),
    http.get(getQulAssetUrl(`p${number}.woff2`), buildFontResponse),
    http.get(`${editionApi}/${number}`, async () => {
      requested.resolve()
      await pending.promise
      return HttpResponse.json({
        ...makeRetainedPageOne(foundationWord),
        number,
        fontSha256: fixtureFontDigest,
      })
    }),
  )
  onTestFinished(() => pending.resolve())
  render(<MushafLab />)

  const firstWord = await screen.findByRole('button', { name: tarteelWord })
  await user.click(firstWord)
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  const source = screen.getByRole('combobox', { name: 'Mushaf source' })
  await user.selectOptions(source, 'quran-com')
  expect(new URLSearchParams(window.location.search).get('page')).toBe(
    String(number),
  )
  expect(screen.queryByRole('region', { name: 'Selected word' })).toBeNull()
  await requested.promise

  await user.selectOptions(source, 'tarteel')
  pending.resolve()
  expect(await screen.findByRole('button', { name: tarteelWord })).toBeVisible()
  expect(screen.queryByRole('button', { name: foundationWord })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Selected word' })).toBeNull()
})
