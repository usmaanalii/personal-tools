import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi } from 'vitest'
import { server } from '../src/test-server'
import {
  getQulAssetUrl,
  fontIntegrity,
  buildFontResponse,
  buildQulPageResponse,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import MushafReader from './mushaf-reader'
import { ReadingEdition } from '../src/app/reading-settings'

import { goToPage, resetMushafReader } from './test-utils/mushaf-reading'

afterEach(resetMushafReader)

it('returns to page 1 and explains the Quran.com page limit', async () => {
  const user = userEvent.setup()
  window.history.replaceState(null, '', '?page=2')
  mockPageFontAndGetRegistry()
  server.use(
    http.get(
      '*/mushaf-reader/page-1.json',
      () => new HttpResponse(null, { status: 503 }),
    ),
    http.get('*/mushaf-reader/page-1.woff2', buildFontResponse),
  )
  render(
    <ReadingEdition value="foundation-1441h">
      <MushafReader />
    </ReadingEdition>,
  )

  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(window.location.search).toBe('?page=1')
  expect(screen.getByText(/Only page 1 is available/i)).toBeVisible()
  expect(screen.queryByRole('spinbutton', { name: 'Page number' })).toBeNull()
})

it('replaces an invalid reader link with QUL 1405H page 1 in the same history entry', async () => {
  const user = userEvent.setup()
  window.history.replaceState(null, '', '?source=unknown&page=2.5&keep=1')
  const historyLength = window.history.length
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)

  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(screen.getByText(/invalid page number/i)).toBeVisible()
  expect(window.location.search).toBe('?page=1&keep=1')
  expect(window.history.length).toBe(historyLength)

  await user.click(screen.getByRole('button', { name: 'بِسۡمِ' }))
  expect(screen.getByRole('region', { name: 'Selected word' })).toBeVisible()
  expect(screen.queryByText(/invalid page number/i)).toBeNull()
})

it.each(['115:1:1', '2:287:1', '1:1:1000'])(
  'shows a page error for an out-of-range word reference %s',
  async (ref) => {
    mockPageFontAndGetRegistry()
    server.use(
      http.get(getQulAssetUrl('p1.json'), () =>
        HttpResponse.json({
          page: 1,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [{ glyph: '', ref, text: 'بِسۡمِ' }],
            },
          ],
        }),
      ),
    )

    render(<MushafReader />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Page 1 could not be loaded',
    )
  },
)

it.each([
  ['an unavailable font', () => new HttpResponse(null, { status: 404 })],
  [
    'a mismatched font',
    () => HttpResponse.arrayBuffer(new Uint8Array([1]).buffer),
  ],
])(
  'shows the first word on retry after a page error caused by %s',
  async (_, fail) => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p1.woff2'), fail, { once: true }),
    )
    render(<MushafReader />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading page 1')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Page 1 could not be loaded',
    )
    expect(
      screen.queryByRole('button', { name: 'بِسۡمِ' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByRole('button', { name: 'بِسۡمِ' })).toBeVisible()
  },
)

it('shows the first word on retry after the page font times out at 10 seconds', async ({
  onTestFinished,
}) => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })

  mockPageFontAndGetRegistry()
  const started = Promise.withResolvers<AbortSignal>()
  const stalled = Promise.withResolvers<void>()
  onTestFinished(() => stalled.resolve())
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(
      getQulAssetUrl('p1.woff2'),
      async ({ request }) => {
        started.resolve(request.signal)
        await stalled.promise

        return buildFontResponse()
      },
      { once: true },
    ),
  )

  render(<MushafReader />)
  const signal = await started.promise
  await act(() => vi.advanceTimersByTimeAsync(9_999))

  expect(screen.getByRole('status')).toHaveTextContent('Loading page 1')

  await act(() => vi.advanceTimersByTimeAsync(1))

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Page 1 could not be loaded',
  )
  expect(signal.aborted).toBe(true)

  vi.useRealTimers()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Retry' }))

  expect(await screen.findByRole('button', { name: 'بِسۡمِ' })).toBeVisible()
})

it('reuses page 302 when the reader returns to page 1 before it loads', async ({
  onTestFinished,
}) => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  const dense = Promise.withResolvers<void>()
  onTestFinished(() => dense.resolve())
  const requested = vi.fn()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('p302.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p302.json'), async () => {
      requested()
      await dense.promise

      return HttpResponse.json({
        page: 302,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: false,
            tokens: [{ glyph: '', text: 'مَرۡيَمَ', ref: '19:16:4' }],
          },
        ],
      })
    }),
  )
  render(<MushafReader />)
  const firstPage = () => screen.getByRole('region', { name: 'Page 1' })
  await screen.findByRole('region', { name: 'Page 1' })
  await user.click(within(firstPage()).getByRole('button', { name: 'بِسۡمِ' }))

  await goToPage(user, 302)
  expect(screen.getByRole('status')).toHaveTextContent('Loading page 302')
  expect(
    screen.queryByRole('region', { name: 'Selected word' }),
  ).not.toBeInTheDocument()
  await goToPage(user, 1)
  await screen.findByRole('region', { name: 'Page 1' })
  dense.resolve()
  expect(firstPage()).toBeVisible()

  await goToPage(user, 302)

  expect(await screen.findByRole('button', { name: 'مَرۡيَمَ' })).toBeVisible()
  expect(requested).toHaveBeenCalledTimes(1)
})

it('releases the displayed page font when the reader unmounts', async () => {
  const fonts = mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const { unmount } = render(<MushafReader />)
  await screen.findByRole('region', { name: 'Page 1' })
  expect(fonts.size).toBe(1)

  unmount()

  expect(fonts.size).toBe(0)
})

it('starts the matched font request while page data is still loading', async () => {
  mockPageFontAndGetRegistry()
  const data = Promise.withResolvers<void>()
  const requestedFont = vi.fn(buildFontResponse)
  server.use(
    http.get(getQulAssetUrl('p1.json'), async () => {
      await data.promise
      return buildQulPageResponse()
    }),
    http.get(getQulAssetUrl('p1.woff2'), requestedFont),
  )
  render(<MushafReader />)

  try {
    await waitFor(() => expect(requestedFont).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('status')).toHaveTextContent('Loading page 1')
  } finally {
    data.resolve()
  }

  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
})

it('reloads page one after visiting five other pages', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  const firstPageRequest = vi.fn(buildQulPageResponse)
  server.use(
    http.get(getQulAssetUrl('p1.json'), firstPageRequest),
    ...[2, 3, 4, 5, 6].flatMap((page) => [
      http.get(getQulAssetUrl(`p${page}.json`), () =>
        HttpResponse.json({
          page,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: false,
              tokens: [{ glyph: '', ref: `2:${page}:1`, text: 'قُلۡ' }],
            },
          ],
        }),
      ),
      http.get(getQulAssetUrl(`p${page}.woff2`), buildFontResponse),
    ]),
  )
  render(<MushafReader />)
  await screen.findByRole('region', { name: 'Page 1' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  for (const page of [2, 3, 4, 5, 6]) {
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await screen.findByRole('region', { name: `Page ${page}` })
  }

  await goToPage(user, 1)

  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(firstPageRequest).toHaveBeenCalledTimes(2)
})
