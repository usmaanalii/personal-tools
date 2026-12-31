import userEvent from '@testing-library/user-event'
import { act, fireEvent, screen, within } from '@testing-library/react'
import { http } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { renderAtPath } from '../src/app/test-utils/render-at-path'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'

import '../src/features/mushaf/test-digital-khatt'

function openReader() {
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    window.history.replaceState({}, '', '/')
  })

  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  renderAtPath(`${import.meta.env.BASE_URL}digitalkhatt/?page=1`)
}

it('opens DigitalKhatt on the requested strict Mushaf page without zoom controls', async () => {
  openReader()

  const printed = await screen.findByRole('region', { name: 'Strict Mushaf' })

  expect(await within(printed).findByText('بِسۡمِ')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'DigitalKhatt' })).toBeVisible()
  expect(
    screen.queryAllByRole('button', { name: /Zoom in|Zoom out|Reset/ }),
  ).toHaveLength(0)
})

it('selects a printed word, shows its reference and clears it on a second click', async () => {
  const user = userEvent.setup()
  openReader()
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })

  await user.click(word)

  expect(word).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText('1:1:1')).toBeVisible()

  await user.click(word)

  expect(word).toHaveAttribute('aria-pressed', 'false')
  expect(screen.queryByText('1:1:1')).toBeNull()
})

it('replaces a selected printed word with a neutral cue and restores it on reveal', async () => {
  const user = userEvent.setup()
  openReader()
  const word = { name: 'بِسۡمِ' }
  await user.click(await screen.findByRole('button', word))

  await user.click(screen.getByRole('button', { name: 'Hide word' }))

  expect(screen.queryByRole('button', word)).toBeNull()
  expect(screen.getByText('Missing word')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Reveal (1)' }))

  expect(screen.getByRole('button', word)).toBeVisible()
  expect(screen.queryByText('Missing word')).toBeNull()
})

it('opens Adaptive at 100% after a pinch on the printed page', async () => {
  openReader()
  const pane = await screen.findByRole('region', { name: 'Strict Mushaf' })
  await within(pane).findByText('بِسۡمِ')
  const first = { clientX: 12, clientY: 10 }

  fireEvent.touchStart(pane, { touches: [first, { ...first, clientY: 90 }] })
  fireEvent.touchMove(pane, { touches: [first, { ...first, clientY: 130 }] })
  fireEvent.touchEnd(pane, { touches: [] })

  await userEvent.click(screen.getByRole('button', { name: 'Adaptive' }))

  expect(screen.getByText('100%')).toBeVisible()
})

it('keeps Adaptive at 135% and Strict Mushaf at 100% after releasing a pinch', async () => {
  openReader()
  await screen.findByText('بِسۡمِ')
  await userEvent.click(screen.getByRole('button', { name: 'Compare' }))
  const pane = screen.getByRole('region', { name: 'Adaptive' })
  const gesture = (width: number) => ({
    touches: [
      { clientX: 0, clientY: 0 },
      { clientX: width, clientY: 0 },
    ],
  })

  fireEvent.touchStart(pane, gesture(100))
  fireEvent.touchMove(pane, gesture(135))
  fireEvent.touchEnd(pane, { touches: [] })
  fireEvent.touchMove(pane, gesture(170))

  expect(screen.getByText('Adaptive 135%')).toBeVisible()
  expect(screen.getByText('Strict Mushaf 100%')).toBeVisible()
})

it('keeps focus on the page field, updates the URL and disables Next after entering 604', async () => {
  const user = userEvent.setup()
  openReader()
  server.use(
    http.get(
      getQulAssetUrl('p604.json'),
      () => new Response(null, { status: 404 }),
    ),
    http.get(
      getQulAssetUrl('p604.woff2'),
      () => new Response(null, { status: 404 }),
    ),
  )

  const input = await screen.findByRole('spinbutton', { name: 'Page number' })

  await user.clear(input)
  await user.type(input, '604{Enter}')

  expect(input).toHaveFocus()
  expect(window.location.search).toBe('?page=604')
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
})

it('updates the page URL and removes the old passage when the next page is unavailable', async () => {
  const user = userEvent.setup()
  openReader()
  server.use(
    http.get(
      getQulAssetUrl('p2.json'),
      () => new Response(null, { status: 404 }),
    ),
    http.get(
      getQulAssetUrl('p2.woff2'),
      () => new Response(null, { status: 404 }),
    ),
  )

  await screen.findByText('بِسۡمِ')
  await user.click(screen.getByRole('button', { name: 'Adaptive' }))
  await user.click(screen.getByRole('button', { name: 'Next page' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Page 2 could not be loaded',
  )
  expect(window.location.search).toBe('?page=2')
  expect(screen.queryByText('بِسۡمِ ۝١')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Previous page' }))

  expect(await screen.findByText('بِسۡمِ ۝١')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
})

it('carries adaptive sizing into Compare and resets it independently of the printed pane', async () => {
  const user = userEvent.setup()
  openReader()
  await screen.findByText('بِسۡمِ')

  await user.click(screen.getByRole('button', { name: 'Adaptive' }))
  await user.click(screen.getByRole('button', { name: 'Zoom in' }))
  await user.click(screen.getByRole('button', { name: 'Compare' }))

  expect(screen.getByText('Strict Mushaf 100%')).toBeVisible()
  expect(screen.getByText('Adaptive 110%')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Reset' }))

  expect(screen.getByText('Adaptive 100%')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Adaptive' }))

  expect(screen.getByText('100%')).toBeVisible()
})

it('keeps loading Adaptive and suggests Strict Mushaf after 10 seconds', async () => {
  openReader()
  await screen.findByText('بِسۡمِ')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })

  fireEvent.click(screen.getByRole('button', { name: 'Adaptive' }))
  await act(() => vi.advanceTimersByTimeAsync(9_999))

  const pane = within(screen.getByRole('region', { name: 'Adaptive' }))
  expect(pane.getByRole('status')).toHaveTextContent('Loading adaptive text')

  await act(() => vi.advanceTimersByTimeAsync(1))

  expect(pane.getByRole('status')).toHaveTextContent(
    'Still loading adaptive text. You can switch to Strict Mushaf.',
  )
  expect(pane.queryByRole('alert')).toBeNull()
})

it('loads the same passage in Adaptive and Compare and shows the printed page only in Compare', async () => {
  const user = userEvent.setup()
  openReader()
  await screen.findByText('بِسۡمِ')

  await user.click(screen.getByRole('button', { name: 'Adaptive' }))

  const pane = within(screen.getByRole('region', { name: 'Adaptive' }))

  expect(await pane.findByText('بِسۡمِ ۝١')).toBeInTheDocument()
  expect(pane.getByRole('status')).toHaveTextContent('Loading adaptive text…')
  expect(screen.queryByRole('region', { name: 'Strict Mushaf' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Compare' }))

  expect(screen.getByText('بِسۡمِ ۝١')).toBeInTheDocument()
  expect(pane.getByRole('status')).toHaveTextContent('Loading adaptive text…')
  expect(screen.getByRole('region', { name: 'Strict Mushaf' })).toBeVisible()
  expect(screen.getByText('Strict Mushaf 100%')).toBeVisible()
})
