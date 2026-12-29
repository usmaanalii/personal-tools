import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it } from 'vitest'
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
import MushafReader from './mushaf-reader'
import { renderAtPath } from '../src/app/test-utils/render-at-path'

import { resetMushafReader } from './test-utils/mushaf-reading'

afterEach(resetMushafReader)

it('opens the default page from a legacy source link with edition-free controls and study link', async () => {
  mockPageFontAndGetRegistry()
  const directory = `${import.meta.env.BASE_URL}qul-1405h/`
  server.use(
    http.get(`${directory}p1.json`, buildQulPageResponse),
    http.get(`${directory}p1.woff2`, buildFontResponse),
  )

  window.history.replaceState(null, '', '?page=1&source=tarteel')
  const user = userEvent.setup()

  render(<MushafReader />)
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(
    screen.queryByRole('combobox', { name: 'Mushaf edition' }),
  ).not.toBeInTheDocument()
  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(screen.getAllByText(/QCF|Mushaf|QUL/i)).toEqual([
    screen.getByRole('heading', { name: 'Mushaf Reader' }),
  ])
  expect(screen.getByRole('link', { name: 'Study this page' })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )

  await user.click(screen.getByRole('button', { name: 'Page menu' }))

  expect(
    screen.getByRole('button', { name: 'Reading settings Strict Mushaf' }),
  ).toBeVisible()
})

it('exposes one Mushaf Reader heading with the page controls closed or open', async () => {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const user = userEvent.setup()
  const title = { level: 1, name: 'Mushaf Reader' }

  render(<MushafReader />)
  await screen.findByRole('region', { name: 'Page 1' })

  expect(screen.getByRole('heading', title)).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(screen.getByRole('heading', title)).toBeVisible()
})

function serveOpeningPages() {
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
}

it('shows the page number and total together in Page navigation', async () => {
  serveOpeningPages()
  const user = userEvent.setup()
  render(<MushafReader />)

  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  const navigation = within(
    screen.getByRole('navigation', { name: 'Page navigation' }),
  )
  expect(
    navigation.getByRole('spinbutton', { name: 'Page number' }),
  ).toHaveValue(1)
  expect(navigation.getByText('of 604')).toBeVisible()
})

it('hides the controls on a swipe even at the edge of the Mushaf', async () => {
  serveOpeningPages()
  render(<MushafReader />)
  const first = await screen.findByRole('region', { name: 'Page 1' })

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
  const second = await screen.findByRole('region', { name: 'Page 2' })
  expect(
    screen.queryByRole('link', { name: 'Sign in' }),
  ).not.toBeInTheDocument()
  expect(window.location.search).toBe('?page=2')

  fireEvent.touchStart(second, { touches: [{ clientX: 150, clientY: 100 }] })
  fireEvent.touchEnd(second, {
    touches: [],
    changedTouches: [{ clientX: 50, clientY: 100 }],
  })
  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(window.location.search).toBe('?page=1')
})

it('keeps the current page for vertical and multi-touch gestures', async () => {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)
  const first = await screen.findByRole('region', { name: 'Page 1' })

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
  render(<MushafReader />)

  const page = await screen.findByRole('region', { name: 'Page 1' })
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
  expect(screen.getByRole('region', { name: 'Page 1' })).toBe(page)
})

it('keeps the controls closed after a swipe until the next tap', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)

  await screen.findByRole('region', { name: 'Page 1' })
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

it('keeps focus in the page field during a swipe and returns it on close', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)

  const first = await screen.findByRole('region', { name: 'Page 1' })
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

it('reveals and hides navigation from the blank margin after selecting a word', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)

  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
  expect(screen.queryByText('Show page controls')).not.toBeInTheDocument()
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

it('focuses Show page controls when Back closes the selected word details', async () => {
  const user = userEvent.setup()
  serveOpeningPages()
  window.history.pushState(null, '', '?page=1')
  window.history.pushState(null, '', '?page=2')
  render(<MushafReader />)
  const word = await screen.findByRole('button', { name: 'الم' })
  word.focus()
  await user.keyboard('{Enter}')

  expect(
    screen.getByRole('button', { name: 'Close word details' }),
  ).toHaveFocus()

  window.history.back()

  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(
    screen.queryByRole('region', { name: 'Selected word' }),
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toHaveFocus()
})

it('focuses the reader heading when Back disables the focused Previous page button', async () => {
  const user = userEvent.setup()
  serveOpeningPages()
  window.history.pushState(null, '', '?page=1')
  window.history.pushState(null, '', '?page=2')
  render(<MushafReader />)
  await screen.findByRole('region', { name: 'Page 2' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  const previous = screen.getByRole('button', { name: 'Previous page' })
  previous.focus()

  window.history.back()

  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(previous).toBeDisabled()
  expect(screen.getByRole('heading', { name: 'Mushaf Reader' })).toHaveFocus()
})

it('keeps focus in Page number after submitting the first page', async () => {
  const user = userEvent.setup()
  serveOpeningPages()
  window.history.replaceState(null, '', '?page=2')
  render(<MushafReader />)
  await screen.findByRole('region', { name: 'Page 2' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  const input = screen.getByRole('spinbutton', { name: 'Page number' })

  await user.clear(input)
  await user.type(input, '1{Enter}')

  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(input).toHaveFocus()
})

it('focuses the reader heading when Previous page reaches the first QUL page', async () => {
  const user = userEvent.setup()
  window.history.replaceState(null, '', '?page=2')
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p2.json'), () => HttpResponse.error()),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
  )

  render(<MushafReader />)

  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  await user.click(screen.getByRole('button', { name: 'Previous page' }))

  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Mushaf Reader' })).toHaveFocus()
})

it('moves keyboard focus to Home when the reader reveals page controls', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)

  await user.tab()
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toHaveFocus()
  await user.keyboard('{Enter}')

  expect(screen.getByRole('link', { name: 'Home' })).toHaveFocus()
  await user.tab()
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveFocus()
})

it('closes the controls and focuses Show page controls on Escape from Home', async () => {
  const user = userEvent.setup()
  serveOpeningPages()
  render(<MushafReader />)
  await user.tab()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('link', { name: 'Home' })).toHaveFocus()
  expect(screen.getByRole('group', { name: 'Page controls' })).toBeVisible()

  await user.keyboard('{Escape}')

  expect(screen.queryByRole('link', { name: 'Home' })).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Show page controls' }),
  ).toHaveFocus()
})

it('hides the toolbar when browser history restores the page', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)

  const reading = await screen.findByRole('region', { name: 'Page 1' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
  fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))

  expect(
    screen.queryByRole('link', { name: 'Sign in' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Page 1' })).toBe(reading)
})

it('updates the account link as the session starts and expires', async () => {
  const user = userEvent.setup()
  const signedIn = createAuthenticatedSession({
    id: 'one',
    email: 'reader@example.test',
  })
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const { rerender } = render(
    <PrototypeLayout session={undefined}>
      <MushafReader />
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
    <PrototypeLayout session={signedIn}>
      <MushafReader />
    </PrototypeLayout>,
  )

  expect(screen.getByRole('link', { name: 'Profile' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Close page controls' }))
  rerender(
    <PrototypeLayout session={guestSession}>
      <MushafReader />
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

it('shows a retry after a failed settings refresh on browser Back and reopens the saved page', async () => {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  let available = true
  renderAtPath(`${import.meta.env.BASE_URL}mushaf-reader/`, {
    observeSession(listener) {
      listener(createAuthenticatedSession({ id: 'reader' }))

      return () => {}
    },
    signIn: async () => {},
    signOut: async () => {},
    reading: {
      async load() {
        if (!available) throw new Error('Offline')

        return { edition: 'qul-1405h', layout: 'strict' }
      },
      save: async () => {},
    },
  })

  const page = { name: 'Page 1' }
  await screen.findByRole('region', page)

  available = false
  fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load reading settings',
  )

  available = true
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

  expect(await screen.findByRole('region', page)).toBeVisible()
})

it('opens the account’s 1421H page from a link to another edition', async () => {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json', 'qul'), buildQulPageResponse),
    http.get(getQulAssetUrl('p1.woff2', 'qul'), buildFontResponse),
  )
  renderAtPath(`${import.meta.env.BASE_URL}mushaf-reader/?source=qul-1405h`, {
    observeSession(listener) {
      listener(createAuthenticatedSession({ id: 'reader' }))

      return () => {}
    },
    signIn: async () => {},
    signOut: async () => {},
    reading: {
      load: async () => ({ edition: 'qul-1421h', layout: 'strict' }),
      save: async () => {},
    },
  })

  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
})
