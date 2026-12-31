import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { server } from '../../test-server'
import { makeRetainedPageOne } from './quran-foundation.test-data'
import { createQuranFoundationSource } from './quran-foundation-source'
import { MushafPage } from './mushaf-page'
import { createQulSource } from './mushaf-pages'
import { acquirePage } from './mushaf-resources'
import {
  getQulAssetUrl,
  fontIntegrity,
  buildFontResponse,
  buildQulPageResponse,
  mockPageFontAndGetRegistry,
} from './mushaf.test-data'

const fixtureIntegrity = fontIntegrity.slice('sha256-'.length)
const foundationFont = (number: number) =>
  `https://verses.quran.foundation/fonts/quran/hafs/v2/woff2/p${number}.woff2`

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'fonts')
})

it('shows the surah and aayah from a right-to-left page without making words interactive', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafPage number={1} />)

  const reading = await screen.findByRole('region', { name: 'Page 1' })
  expect(reading).toHaveAttribute('lang', 'ar')
  expect(reading).toHaveAttribute('dir', 'rtl')
  expect(within(reading).getByText('بِسۡمِ')).toBeInTheDocument()
  expect(
    within(reading).queryByRole('button', { name: 'بِسۡمِ' }),
  ).not.toBeInTheDocument()
  expect(window.location.search).toBe('')

  const marker = within(reading).getByRole('button', { name: 'Aayah 1:1' })
  await user.click(marker)

  const details = screen.getByRole('dialog', { name: 'Aayah 1:1' })
  expect(within(details).getByText('الفاتحة')).toBeVisible()

  await user.keyboard('{Escape}')

  expect(details).not.toBeInTheDocument()
  expect(marker).toHaveFocus()
})

it('keeps the recall page blank until the word and its marker are revealed', async () => {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const { rerender } = render(
    <MushafPage number={1} recall={{ visible: new Set() }} />,
  )

  const page = await screen.findByRole('region', { name: 'Page 1' })

  expect(within(page).getByText('Missing word')).toBeInTheDocument()
  expect(within(page).queryByText('بِسۡمِ')).not.toBeInTheDocument()
  expect(within(page).queryByRole('button')).not.toBeInTheDocument()

  rerender(
    <MushafPage
      number={1}
      recall={{ visible: new Set(['1:1:1']), current: '1:1:1' }}
    />,
  )

  expect(within(page).getByText('بِسۡمِ').parentElement).toHaveAttribute(
    'aria-current',
    'true',
  )
  expect(within(page).getByText('١')).toBeInTheDocument()
})

it('activates an aayah once during a touch hold and ignores short taps and release clicks', async () => {
  const touch = { pointerType: 'touch', pointerId: 1, isPrimary: true }
  const activate = vi.fn()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafPage number={1} onAyahActivate={activate} />)

  const marker = await screen.findByRole('button', { name: 'Aayah 1:1' })
  vi.useFakeTimers()
  onTestFinished(() => {
    vi.useRealTimers()
  })

  fireEvent.pointerDown(marker, touch)
  fireEvent.pointerUp(marker, touch)
  fireEvent.click(marker, { detail: 1 })
  vi.advanceTimersByTime(500)

  expect(activate).not.toHaveBeenCalled()

  fireEvent.pointerDown(marker, touch)
  vi.advanceTimersByTime(499)

  expect(activate).not.toHaveBeenCalled()

  vi.advanceTimersByTime(1)

  expect(activate).toHaveBeenCalledExactlyOnceWith({
    ayah: '1:1',
    text: '١',
    trigger: marker,
    keyboard: false,
  })

  fireEvent.pointerUp(marker, touch)
  fireEvent.click(marker, { detail: 1 })

  expect(activate).toHaveBeenCalledTimes(1)
})

it('ignores aayah holds interrupted by a swipe or pointer cancellation', async () => {
  const touch = {
    pointerType: 'touch',
    pointerId: 1,
    isPrimary: true,
    clientX: 10,
    clientY: 8,
  }
  const activate = vi.fn()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafPage number={1} onAyahActivate={activate} />)

  const marker = await screen.findByRole('button', { name: 'Aayah 1:1' })
  vi.useFakeTimers()
  onTestFinished(() => {
    vi.useRealTimers()
  })

  fireEvent.pointerDown(marker, touch)
  fireEvent.pointerMove(marker, { ...touch, clientX: 90 })
  vi.advanceTimersByTime(500)

  expect(activate).not.toHaveBeenCalled()

  fireEvent.pointerDown(marker, touch)
  fireEvent.pointerCancel(marker, touch)
  vi.advanceTimersByTime(500)

  expect(activate).not.toHaveBeenCalled()
})

it('reaches the aayah by arrow key without adding a second Tab stop to the page', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(
    <>
      <MushafPage number={1} arrowKeyNavigation onWordActivate={vi.fn()} />

      <button type="button">Next control</button>
    </>,
  )

  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
  word.focus()
  await user.tab()

  expect(screen.getByRole('button', { name: 'Next control' })).toHaveFocus()

  await user.tab({ shift: true })
  await user.keyboard('{ArrowLeft}')

  expect(screen.getByRole('button', { name: 'Aayah 1:1' })).toHaveFocus()
})

it('fits the page font to the widest line including the space between words', async () => {
  mockPageFontAndGetRegistry()
  const widths = new Map([
    ['', 800],
    ['', 600],
    ['', 100],
  ])
  const canvas = HTMLCanvasElement.prototype
  const getContext = canvas.getContext
  onTestFinished(() => {
    Object.defineProperty(canvas, 'getContext', { value: getContext })
  })

  Object.defineProperty(canvas, 'getContext', {
    value: () => ({
      measureText: (glyph: string) => ({ width: widths.get(glyph) }),
    }),
  })

  server.use(
    http.get(getQulAssetUrl('p3.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p3.json'), () =>
      HttpResponse.json({
        page: 3,
        fontIntegrity,
        lines: [
          ['', ''],
          ['', '', ''],
        ].map((glyphs, line) => ({
          type: 'ayah',
          centered: false,
          tokens: glyphs.map((glyph, word) => ({
            glyph,
            text: 'كلمة',
            ref: `2:${line + 6}:${word + 1}`,
          })),
        })),
      }),
    ),
  )

  const page = acquirePage(3, createQulSource(), false)
  onTestFinished(page.release)
  const reading = await page.ready

  expect(reading?.fontSize).toBeCloseTo(6.05)
})

it('tabs to the first word when the highlight is on another page', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(
    <MushafPage
      number={1}
      onWordActivate={vi.fn()}
      arrowKeyNavigation
      highlightedWords={['2:1:1']}
    />,
  )

  const first = await screen.findByRole('button', { name: 'بِسۡمِ' })

  await user.tab()

  expect(first).toHaveFocus()
})

it('shares concurrent page requests and keeps the font until both readers leave', async () => {
  const fonts = mockPageFontAndGetRegistry()
  const requested = vi.fn(buildQulPageResponse)
  server.use(http.get(getQulAssetUrl('p1.json'), requested))
  const first = render(<MushafPage number={1} />)
  const second = render(<MushafPage number={1} />)

  await within(first.container).findByRole('region', { name: 'Page 1' })
  await within(second.container).findByRole('region', { name: 'Page 1' })
  expect(requested).toHaveBeenCalledTimes(1)
  expect(fonts.size).toBe(1)

  first.unmount()

  expect(screen.getByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(fonts.size).toBe(1)

  second.unmount()

  expect(fonts.size).toBe(0)
})

it('rejects a QUL page cancelled while its font is decoding', async () => {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const controller = new AbortController()
  const decode = vi
    .spyOn(FontFace.prototype, 'load')
    .mockImplementationOnce(async function (this: FontFace) {
      controller.abort()

      return this
    })

  onTestFinished(() => decode.mockRestore())

  const page = createQulSource().load(1, controller.signal, false)

  await expect(page).rejects.toMatchObject({ name: 'AbortError' })
})

it('shows the first page from a custom asset directory', async () => {
  mockPageFontAndGetRegistry()
  const directory = new URL('/catalogue/qul/', window.location.origin)
  server.use(
    http.get(new URL('p1.json', directory).href, buildQulPageResponse),
    http.get(new URL('p1.woff2', directory).href, buildFontResponse),
    http.get(
      getQulAssetUrl('p1.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
  )
  render(<MushafPage number={1} assetBaseUrl={directory.href} />)

  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
})

it('highlights the selected Foundation words and reports the activated word', async () => {
  mockPageFontAndGetRegistry()
  const pageUrl = 'https://example.test/quran/pages/1'
  const source = createQuranFoundationSource(pageUrl)
  const activate = vi.fn()
  const requestPage = vi.fn(() =>
    HttpResponse.json({
      ...makeRetainedPageOne('كَلِمَةٌ'),
      number: 1,
      fontSha256: fixtureIntegrity,
    }),
  )
  server.use(
    http.get(pageUrl, requestPage),
    http.get(foundationFont(1), buildFontResponse),
  )
  const reader = render(
    <MushafPage number={1} source={source} onWordActivate={activate} />,
  )
  const region = await screen.findByRole('region', { name: 'Page 1' })
  const words = within(region).getAllByRole('button', { name: 'كَلِمَةٌ' })

  const [first] = words
  if (!first) throw new Error('Expected selectable Foundation words')
  await userEvent.click(first)
  expect(activate).toHaveBeenCalledWith({
    ref: '1:1:1',
    text: 'كَلِمَةٌ',
    trigger: words[0],
    keyboard: false,
  })
  expect(words[0]).toHaveAttribute('aria-pressed', 'false')

  reader.rerender(
    <MushafPage
      number={1}
      source={source}
      onWordActivate={activate}
      highlightedWords={['1:1:1', '1:1:2']}
    />,
  )
  expect(within(region).getAllByRole('button', { pressed: true })).toEqual(
    words.slice(0, 2),
  )
  reader.rerender(<MushafPage number={1} source={source} />)
  expect(
    within(region).queryByRole('button', { name: 'كَلِمَةٌ' }),
  ).not.toBeInTheDocument()
  expect(
    within(region).getByRole('button', { name: 'Aayah 1:7' }),
  ).toBeVisible()
  expect(requestPage).toHaveBeenCalledTimes(1)
})

it('keeps same-number QUL and Foundation readers on independent fonts', async () => {
  const fonts = mockPageFontAndGetRegistry()
  const url = 'https://example.test/quran/pages/1'
  const source = createQuranFoundationSource(url)
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(url, () =>
      HttpResponse.json({
        ...makeRetainedPageOne('كَلِمَةٌ'),
        number: 1,
        fontSha256: fixtureIntegrity,
      }),
    ),
    http.get(foundationFont(1), buildFontResponse),
  )

  const qul = render(<MushafPage number={1} />)
  const foundation = render(<MushafPage number={1} source={source} />)
  await within(qul.container).findByText('بِسۡمِ')
  await within(foundation.container).findAllByText('كَلِمَةٌ')

  const families = Array.from(fonts, (font) => font.family)
  expect(new Set(families).size).toBe(2)
  qul.unmount()
  expect(fonts.size).toBe(1)
  expect(within(foundation.container).getAllByText('كَلِمَةٌ')).toHaveLength(29)
  foundation.unmount()
  expect(fonts.size).toBe(0)
})

it('shares concurrent Foundation reads and revalidates a later visit even with an active reader', async () => {
  const fonts = mockPageFontAndGetRegistry()
  const url = 'https://example.test/quran/pages/1'
  const fetchPage = vi.fn(globalThis.fetch)
  const source = createQuranFoundationSource(url, fetchPage)
  const request = vi.fn(() => {
    if (requestCount++ > 0) return new HttpResponse(null, { status: 503 })
    return HttpResponse.json({
      ...makeRetainedPageOne('كَلِمَةٌ'),
      number: 1,
      fontSha256: fixtureIntegrity,
    })
  })
  let requestCount = 0
  server.use(
    http.get(url, request),
    http.get(foundationFont(1), buildFontResponse),
  )

  const first = render(<MushafPage number={1} source={source} />)
  const second = render(<MushafPage number={1} source={source} />)
  await within(first.container).findAllByText('كَلِمَةٌ')
  await within(second.container).findAllByText('كَلِمَةٌ')
  expect(request).toHaveBeenCalledTimes(1)
  expect(fonts.size).toBe(1)
  first.unmount()
  expect(fonts.size).toBe(1)

  const later = render(<MushafPage number={1} source={source} />)
  expect(await within(later.container).findByRole('alert')).toBeVisible()
  expect(request).toHaveBeenCalledTimes(2)
  expect(fetchPage).toHaveBeenCalledWith(
    new URL(url),
    expect.objectContaining({ cache: 'no-store' }),
  )
  expect(within(later.container).queryByText('كَلِمَةٌ')).not.toBeInTheDocument()
  second.unmount()
  expect(fonts.size).toBe(0)
})

it('discards a delayed Foundation page when switched to QUL at the same number', async () => {
  const fonts = mockPageFontAndGetRegistry()
  const url = 'https://example.test/quran/pages/1'
  const source = createQuranFoundationSource(url)
  const started = Promise.withResolvers<void>()
  const response = Promise.withResolvers<Response>()
  const canceled = Promise.withResolvers<void>()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(url, ({ request }) => {
      request.signal.addEventListener('abort', () => canceled.resolve(), {
        once: true,
      })
      started.resolve()
      return response.promise
    }),
    http.get(foundationFont(1), buildFontResponse),
  )
  const reader = render(<MushafPage number={1} source={source} />)
  await started.promise

  reader.rerender(<MushafPage number={1} />)
  await canceled.promise
  response.resolve(
    HttpResponse.json({
      ...makeRetainedPageOne('كَلِمَةٌ'),
      number: 1,
      fontSha256: fixtureIntegrity,
    }),
  )

  expect(await screen.findByText('بِسۡمِ')).toBeInTheDocument()
  expect(screen.queryByText('كَلِمَةٌ')).not.toBeInTheDocument()
  expect(fonts.size).toBe(1)
})
