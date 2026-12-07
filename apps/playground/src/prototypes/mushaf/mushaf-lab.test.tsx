import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi } from 'vitest'
import { server } from '../../test-server'
import MushafLab from './mushaf-lab'

const fontIntegrity = 'sha256-3z9hmASpL9tAVxktxD3XSOp3itxSvEmM6AUkwBS4ERk='

const asset = (file: string) =>
  new URL(`${import.meta.env.BASE_URL}qul/${file}`, window.location.origin).href

function pageResponse() {
  return HttpResponse.json({
    page: 1,
    fontIntegrity,
    lines: [
      { type: 'surah_name', centered: true, surah: 1 },
      {
        type: 'ayah',
        centered: true,
        tokens: [
          { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' },
          { glyph: '', ref: null, text: '١' },
        ],
      },
    ],
  })
}

function supportPageFont() {
  server.use(
    http.get(asset('p1.woff2'), () =>
      HttpResponse.arrayBuffer(new ArrayBuffer(4)),
    ),
  )
  vi.stubGlobal(
    'FontFace',
    class {
      async load() {
        return this
      }
    },
  )
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: Object.assign(new Set(), { add: vi.fn() }),
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'fonts')
  window.history.replaceState(null, '', window.location.pathname)
})

it('shows verified Arabic and the canonical reference and restores focus on dismissal', async () => {
  const user = userEvent.setup()
  supportPageFont()
  server.use(http.get(asset('p1.json'), pageResponse))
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

it('keeps words hidden when a font request fails and lets the reader retry', async () => {
  const user = userEvent.setup()
  supportPageFont()
  server.use(
    http.get(asset('p1.json'), pageResponse),
    http.get(asset('p1.woff2'), () => new HttpResponse(null, { status: 404 }), {
      once: true,
    }),
    http.get(asset('p1.woff2'), () =>
      HttpResponse.arrayBuffer(new ArrayBuffer(4)),
    ),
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

it('ignores a delayed page after returning to page 1 and reuses the pending page on the next visit', async () => {
  const user = userEvent.setup()
  supportPageFont()
  const dense = Promise.withResolvers<void>()
  const requested = vi.fn()
  server.use(
    http.get(asset('p1.json'), pageResponse),
    http.get(asset('p302.woff2'), () =>
      HttpResponse.arrayBuffer(new ArrayBuffer(4)),
    ),
    http.get(asset('p302.json'), async () => {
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
  const chooser = screen.getByRole('combobox', { name: 'Sample page' })
  await screen.findByRole('region', { name: 'Mushaf page 1' })
  await user.click(within(firstPage()).getByRole('button', { name: 'بِسۡمِ' }))

  await user.selectOptions(chooser, '302')
  expect(screen.getByRole('status')).toHaveTextContent(
    'Loading Mushaf page 302',
  )
  expect(
    screen.queryByRole('region', { name: 'Selected word' }),
  ).not.toBeInTheDocument()
  await user.selectOptions(chooser, '1')
  await screen.findByRole('region', { name: 'Mushaf page 1' })
  dense.resolve()
  expect(firstPage()).toBeVisible()

  await user.selectOptions(chooser, '302')

  expect(await screen.findByRole('button', { name: 'مَرۡيَمَ' })).toBeVisible()
  expect(requested).toHaveBeenCalledTimes(1)
})

it('shows all five sample choices and keeps headings and basmallah outside the selectable words', async () => {
  const user = userEvent.setup()
  supportPageFont()
  server.use(
    http.get(asset('p1.json'), pageResponse),
    http.get(asset('p604.woff2'), () =>
      HttpResponse.arrayBuffer(new ArrayBuffer(4)),
    ),
    http.get(asset('p604.json'), () =>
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
  const chooser = screen.getByRole('combobox', { name: 'Sample page' })
  expect(
    within(chooser)
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['1', '2', '3', '302', '604'])
  await user.selectOptions(chooser, '604')

  const page = await screen.findByRole('region', { name: 'Mushaf page 604' })
  expect(within(page).getByRole('heading', { level: 2 })).toHaveTextContent(
    'الإِخْلَاص',
  )
  expect(within(page).getByText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ')).toBeVisible()
  expect(within(page).getAllByRole('button')).toEqual([
    within(page).getByRole('button', { name: 'قُلۡ' }),
  ])
})

it('opens a directly linked sample without requesting page 1', async () => {
  supportPageFont()
  const requestedFirstPage = vi.fn(pageResponse)
  server.use(
    http.get(asset('p1.json'), requestedFirstPage),
    http.get(asset('p3.json'), () =>
      HttpResponse.json({
        page: 3,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: false,
            tokens: [{ glyph: '', text: 'قَالُواْ', ref: '2:11:6' }],
          },
        ],
      }),
    ),
    http.get(asset('p3.woff2'), () =>
      HttpResponse.arrayBuffer(new ArrayBuffer(4)),
    ),
  )
  window.history.replaceState(null, '', '?page=3')
  render(<MushafLab />)

  expect(
    await screen.findByRole('region', { name: 'Mushaf page 3' }),
  ).toBeVisible()
  expect(screen.getByRole('combobox', { name: 'Sample page' })).toHaveValue('3')
  expect(requestedFirstPage).not.toHaveBeenCalled()
})

it('starts the matched font request while page data is still loading', async () => {
  supportPageFont()
  const data = Promise.withResolvers<void>()
  const requestedFont = vi.fn(() =>
    HttpResponse.arrayBuffer(new ArrayBuffer(4)),
  )
  server.use(
    http.get(asset('p1.json'), async () => {
      await data.promise
      return pageResponse()
    }),
    http.get(asset('p1.woff2'), requestedFont),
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
