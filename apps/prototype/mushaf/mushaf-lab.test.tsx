import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi } from 'vitest'
import { createAuthenticatedSession } from '@scratch-pages/auth'
import { guestSession, PrototypeLayout } from '../src/app/prototype-layout'
import { server } from '../src/test-server'
import {
  getQulAssetUrl,
  fontIntegrity,
  buildFontResponse,
  buildQulPageResponse,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import MushafLab from './mushaf-lab'

async function goToPage(
  user: ReturnType<typeof userEvent.setup>,
  number: number,
) {
  const toggle = screen.queryByRole('button', { name: 'Show page controls' })
  if (toggle) await user.click(toggle)
  const input = screen.getByRole('spinbutton', { name: 'Page number' })
  await user.clear(input)
  await user.type(input, `${number}{Enter}`)
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'fonts')
  window.history.replaceState(null, '', window.location.pathname)
})

it('returns to page one and explains the coverage when switching to a one-page source', async () => {
  const user = userEvent.setup()
  window.history.replaceState(null, '', '?page=2')
  mockPageFontAndGetRegistry()
  server.use(
    http.get(
      getQulAssetUrl('p2.json'),
      () => new HttpResponse(null, { status: 503 }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.get(
      '*/quran-com-mushaf/page-1.json',
      () => new HttpResponse(null, { status: 503 }),
    ),
    http.get('*/quran-com-mushaf/page-1.woff2', buildFontResponse),
  )
  render(<MushafLab />)

  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  await user.selectOptions(screen.getByLabelText('Mushaf source'), 'quran-com')

  expect(window.location.search).toBe('?page=1&source=quran-com')
  expect(screen.getByText(/Quran\.com only supports page 1/i)).toBeVisible()
  expect(screen.queryByRole('spinbutton', { name: 'Page number' })).toBeNull()
})

it('normalises an unknown source and an invalid page without adding history', async () => {
  const user = userEvent.setup()
  window.history.replaceState(null, '', '?source=unknown&page=2.5&keep=1')
  const historyLength = window.history.length
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafLab />)

  expect(
    await screen.findByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()
  expect(screen.getByText(/unknown Mushaf source/i)).toBeVisible()
  expect(screen.getByText(/invalid page number/i)).toBeVisible()
  expect(window.location.search).toBe('?source=tarteel&page=1&keep=1')
  expect(window.history.length).toBe(historyLength)

  await user.click(screen.getByRole('button', { name: 'بِسۡمِ' }))
  expect(screen.getByRole('region', { name: 'Selected word' })).toBeVisible()
  expect(screen.queryByText(/invalid page number/i)).toBeNull()
})

it('dismisses the controls on a reading swipe, including at the page boundary', async () => {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({
        page: 2,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: true,
            tokens: [{ glyph: '', ref: '2:1:1', text: 'الم' }],
          },
        ],
      }),
    ),
  )
  render(<MushafLab />)
  const first = await screen.findByRole('region', { name: 'Mushaf page 1' })

  fireEvent.click(screen.getByRole('button', { name: 'Show page controls' }))
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
  fireEvent.touchStart(first, { touches: [{ clientX: 150, clientY: 100 }] })
  fireEvent.touchEnd(first, {
    touches: [],
    changedTouches: [{ clientX: 50, clientY: 100 }],
  })
  expect(first).toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: 'Sign in' }),
  ).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Show page controls' }))
  fireEvent.touchStart(first, { touches: [{ clientX: 100, clientY: 100 }] })
  fireEvent.touchEnd(first, {
    touches: [],
    changedTouches: [{ clientX: 200, clientY: 105 }],
  })
  const second = await screen.findByRole('region', { name: 'Mushaf page 2' })
  expect(
    screen.queryByRole('link', { name: 'Sign in' }),
  ).not.toBeInTheDocument()
  expect(window.location.search).toBe('?page=2')

  fireEvent.touchStart(second, { touches: [{ clientX: 150, clientY: 100 }] })
  fireEvent.touchEnd(second, {
    touches: [],
    changedTouches: [{ clientX: 50, clientY: 100 }],
  })
  expect(
    await screen.findByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()
  expect(window.location.search).toBe('?page=1')
})

it('keeps the current page for vertical and multi-touch gestures', async () => {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafLab />)
  const first = await screen.findByRole('region', { name: 'Mushaf page 1' })

  fireEvent.touchStart(first, { touches: [{ clientX: 200, clientY: 50 }] })
  fireEvent.touchEnd(first, {
    touches: [],
    changedTouches: [{ clientX: 150, clientY: 200 }],
  })
  fireEvent.touchStart(first, {
    touches: [
      { clientX: 200, clientY: 50 },
      { clientX: 220, clientY: 50 },
    ],
  })
  fireEvent.touchEnd(first, {
    touches: [],
    changedTouches: [{ clientX: 70, clientY: 50 }],
  })

  expect(first).toBeVisible()
  expect(window.location.search).toBe('')
})

it('leaves the current page and text selection in place during a touch selection', async ({
  onTestFinished,
}) => {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafLab />)

  const page = await screen.findByRole('region', { name: 'Mushaf page 1' })
  const title = within(page).getByRole('heading')
  const selected = window.getSelection()
  const range = document.createRange()
  range.selectNodeContents(title)
  selected?.removeAllRanges()
  selected?.addRange(range)
  onTestFinished(() => selected?.removeAllRanges())

  fireEvent.touchStart(page, { touches: [{ clientX: 100, clientY: 100 }] })
  fireEvent.touchEnd(page, {
    touches: [],
    changedTouches: [{ clientX: 200, clientY: 100 }],
  })

  expect(window.location.search).toBe('')
  expect(selected?.toString()).toBe(title.textContent)
  expect(screen.getByRole('region', { name: 'Mushaf page 1' })).toBe(page)
})

it('ignores a click from a completed swipe before accepting a new tap', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafLab />)

  await screen.findByRole('region', { name: 'Mushaf page 1' })
  const toggle = screen.getByRole('button', { name: 'Show page controls' })
  fireEvent.touchStart(toggle, { touches: [{ clientX: 150, clientY: 100 }] })
  fireEvent.touchEnd(toggle, {
    touches: [],
    changedTouches: [{ clientX: 50, clientY: 100 }],
  })
  fireEvent.click(toggle, { detail: 1 })

  expect(
    screen.queryByRole('link', { name: 'Sign in' }),
  ).not.toBeInTheDocument()

  await user.click(toggle)

  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
})

it('keeps the page-number input focused on a swipe and restores focus on explicit close', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafLab />)

  const first = await screen.findByRole('region', { name: 'Mushaf page 1' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  const input = screen.getByRole('spinbutton', { name: 'Page number' })
  await user.click(input)
  fireEvent.touchStart(first, { touches: [{ clientX: 150, clientY: 100 }] })
  fireEvent.touchEnd(first, {
    touches: [],
    changedTouches: [{ clientX: 50, clientY: 100 }],
  })

  expect(input).toHaveFocus()
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Close page controls' }))

  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toHaveFocus()
})

it('reveals and hides navigation after selecting a word', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafLab />)

  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
  expect(screen.getByText('Show page controls')).toBeVisible()
  expect(
    screen.queryByRole('spinbutton', { name: 'Page number' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: 'Sign in' }),
  ).not.toBeInTheDocument()
  await user.click(word)
  expect(screen.getByRole('region', { name: 'Selected word' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  expect(screen.getByRole('spinbutton', { name: 'Page number' })).toBeVisible()
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Hide page controls' }))
  expect(
    screen.queryByRole('spinbutton', { name: 'Page number' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: 'Sign in' }),
  ).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  await user.click(screen.getByRole('button', { name: 'Close page controls' }))
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toHaveFocus()
})

it('moves keyboard focus to Home when the reader reveals page controls', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafLab />)

  await user.tab()
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toHaveFocus()
  await user.keyboard('{Enter}')

  expect(screen.getByRole('link', { name: 'Home' })).toHaveFocus()
  await user.tab()
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveFocus()
})

it('closes the toolbar when the browser restores the reading page from its back-forward cache', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafLab />)

  const reading = await screen.findByRole('region', { name: 'Mushaf page 1' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
  fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))

  expect(
    screen.queryByRole('link', { name: 'Sign in' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Mushaf page 1' })).toBe(reading)
})

it('updates the revealed toolbar when the session resolves and keeps it hidden on expiry', async () => {
  const user = userEvent.setup()
  const signedIn = createAuthenticatedSession({
    id: 'one',
    email: 'reader@example.test',
  })
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const { rerender } = render(
    <PrototypeLayout toolbarPlacement="reader" session={undefined}>
      <MushafLab />
    </PrototypeLayout>,
  )

  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  expect(screen.getByRole('link', { name: 'Home' })).toBeVisible()
  expect(
    screen.queryByRole('link', { name: 'Sign in' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: 'Profile' }),
  ).not.toBeInTheDocument()
  rerender(
    <PrototypeLayout toolbarPlacement="reader" session={signedIn}>
      <MushafLab />
    </PrototypeLayout>,
  )

  expect(screen.getByRole('link', { name: 'Profile' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Close page controls' }))
  rerender(
    <PrototypeLayout toolbarPlacement="reader" session={guestSession}>
      <MushafLab />
    </PrototypeLayout>,
  )
  expect(
    screen.queryByRole('link', { name: 'Sign in' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: 'Profile' }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
})

it('closes word details when the selected word is activated again', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafLab />)

  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
  await user.click(word)
  await user.click(word)

  expect(
    screen.queryByRole('region', { name: 'Selected word' }),
  ).not.toBeInTheDocument()
  expect(word).toHaveAttribute('aria-pressed', 'false')
})

it('shows the selected Arabic word and reference and restores focus on dismissal', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafLab />)

  const page = await screen.findByRole('region', { name: 'Mushaf page 1' })
  const word = within(page).getByRole('button', { name: 'بِسۡمِ' })
  expect(within(page).getAllByRole('button')).toEqual([word])
  expect(word).toHaveAttribute('aria-pressed', 'false')

  word.focus()
  await user.keyboard('{Enter}')

  const details = screen.getByRole('region', { name: 'Selected word' })
  expect(within(details).getByText('1:1:1')).toBeVisible()
  expect(within(details).getByText('بِسۡمِ')).toHaveAttribute('lang', 'ar')
  expect(word).toHaveAttribute('aria-pressed', 'true')
  expect(
    within(details).getByRole('button', { name: 'Close word details' }),
  ).toHaveFocus()

  await user.keyboard('{Escape}')

  expect(details).not.toBeInTheDocument()
  expect(word).toHaveFocus()
  expect(word).toHaveAttribute('aria-pressed', 'false')
})

it.each([
  ['an unavailable font', () => new HttpResponse(null, { status: 404 })],
  [
    'a mismatched font',
    () => HttpResponse.arrayBuffer(new Uint8Array([1]).buffer),
  ],
])('keeps words hidden with %s and lets the reader retry', async (_, fail) => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('p1.woff2'), fail, { once: true }),
  )
  render(<MushafLab />)

  expect(screen.getByRole('status')).toHaveTextContent('Loading Mushaf page 1')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Mushaf page 1 could not be loaded',
  )
  expect(screen.queryByRole('button', { name: 'بِسۡمِ' })).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Retry' }))

  expect(await screen.findByRole('button', { name: 'بِسۡمِ' })).toBeVisible()
})

it('ignores a delayed page after returning to page 1 and reuses the pending page on the next visit', async ({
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
  render(<MushafLab />)
  const firstPage = () => screen.getByRole('region', { name: 'Mushaf page 1' })
  await screen.findByRole('region', { name: 'Mushaf page 1' })
  await user.click(within(firstPage()).getByRole('button', { name: 'بِسۡمِ' }))

  await goToPage(user, 302)
  expect(screen.getByRole('status')).toHaveTextContent(
    'Loading Mushaf page 302',
  )
  expect(
    screen.queryByRole('region', { name: 'Selected word' }),
  ).not.toBeInTheDocument()
  await goToPage(user, 1)
  await screen.findByRole('region', { name: 'Mushaf page 1' })
  dense.resolve()
  expect(firstPage()).toBeVisible()

  await goToPage(user, 302)

  expect(await screen.findByRole('button', { name: 'مَرۡيَمَ' })).toBeVisible()
  expect(requested).toHaveBeenCalledTimes(1)
})

it('releases the displayed page font when the reader unmounts', async () => {
  const fonts = mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const { unmount } = render(<MushafLab />)
  await screen.findByRole('region', { name: 'Mushaf page 1' })
  expect(fonts.size).toBe(1)

  unmount()

  expect(fonts.size).toBe(0)
})

it('keeps headings and basmallah outside the selectable words on the last page', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('p604.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p604.json'), () =>
      HttpResponse.json({
        page: 604,
        fontIntegrity,
        lines: [
          { type: 'surah_name', centered: true, surah: 112 },
          { type: 'basmallah', centered: true },
          {
            type: 'ayah',
            centered: true,
            tokens: [
              { glyph: '', ref: '112:1:1', text: 'قُلۡ' },
              { glyph: '', ref: null, text: '١' },
            ],
          },
        ],
      }),
    ),
  )
  render(<MushafLab />)
  await goToPage(user, 604)
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()

  const page = await screen.findByRole('region', { name: 'Mushaf page 604' })
  expect(within(page).getByRole('heading', { level: 2 })).toHaveTextContent(
    'الإخلاص',
  )
  expect(within(page).getByText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ')).toBeVisible()
  expect(within(page).getAllByRole('button')).toEqual([
    within(page).getByRole('button', { name: 'قُلۡ' }),
  ])
})

it('opens a directly linked non-sample page with the At-Tawbah heading', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  const requestedFirstPage = vi.fn(buildQulPageResponse)
  server.use(
    http.get(getQulAssetUrl('p1.json'), requestedFirstPage),
    http.get(getQulAssetUrl('p187.json'), () =>
      HttpResponse.json({
        page: 187,
        fontIntegrity,
        lines: [
          { type: 'surah_name', centered: true, surah: 9 },
          {
            type: 'ayah',
            centered: false,
            tokens: [{ glyph: '', text: 'قَالُواْ', ref: '9:1:1' }],
          },
        ],
      }),
    ),
    http.get(getQulAssetUrl('p187.woff2'), buildFontResponse),
  )
  window.history.replaceState(null, '', '?page=187')
  render(<MushafLab />)

  const page = await screen.findByRole('region', { name: 'Mushaf page 187' })
  expect(within(page).getByRole('heading', { level: 2 })).toHaveTextContent(
    'التوبة',
  )
  expect(
    within(page).queryByText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'),
  ).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  expect(screen.getByRole('spinbutton', { name: 'Page number' })).toHaveValue(
    187,
  )
  expect(requestedFirstPage).not.toHaveBeenCalled()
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
  render(<MushafLab />)

  try {
    await waitFor(() => expect(requestedFont).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading Mushaf page 1',
    )
  } finally {
    data.resolve()
  }

  expect(
    await screen.findByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()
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
  render(<MushafLab />)
  await screen.findByRole('region', { name: 'Mushaf page 1' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  for (const page of [2, 3, 4, 5, 6]) {
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await screen.findByRole('region', { name: `Mushaf page ${page}` })
  }

  await goToPage(user, 1)

  expect(
    await screen.findByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()
  expect(firstPageRequest).toHaveBeenCalledTimes(2)
})
