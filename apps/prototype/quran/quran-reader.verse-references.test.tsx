import { screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import {
  server,
  chapterCatalogueEndpoint,
  mockVersePage,
} from '../src/test-server'
import { renderReader } from './quran-reader.test-render'

afterEach(() => window.history.pushState({}, '', '/'))

it('opens a direct verse reference from Search', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect(await screen.findByText('1:3')).toBeVisible()
  expect(screen.getByText('1:3').closest('article')).toHaveFocus()
})

it('retains the reference when returning to Search', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  await screen.findByText('1:3')
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  expect(screen.getByRole('textbox', { name: 'Search the Quran' })).toHaveValue(
    '1:3',
  )
})

it('removes the verse highlight after navigation', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  const verse = (await screen.findByText('1:3')).closest('article')
  expect(verse).toHaveClass('bg-ui-background')
  await waitFor(() => expect(verse).not.toHaveClass('bg-ui-background'), {
    timeout: 3500,
  })
})

it('clears the verse highlight when leaving and returning to Read', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect(screen.getByText('1:3').closest('article')).toHaveClass(
    'bg-ui-background',
  )
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.click(screen.getByRole('button', { name: 'Read' }))
  expect(screen.getByText('1:3').closest('article')).not.toHaveClass(
    'bg-ui-background',
  )
})

it('keeps the verse highlighted after the reader bookmarks it during a jump', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  const bookmark = await screen.findByRole('button', {
    name: 'Bookmark verse 3',
  })
  expect(bookmark.closest('article')).toHaveClass('bg-ui-background')
  await user.click(bookmark)
  await new Promise((resolve) => setTimeout(resolve, 2200))
  expect(bookmark).toHaveAttribute('aria-pressed', 'true')
  expect(bookmark.closest('article')).toHaveClass('bg-ui-background')
})

it('explains when a verse reference is out of range', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:8',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter a valid chapter and verse reference.',
  )
  expect(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
  ).toHaveAttribute('aria-invalid', 'true')
})

it('opens the last verse of a chapter', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:7',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect((await screen.findByText('1:7')).closest('article')).toHaveFocus()
})

it('clears reference errors when the query is edited', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  const input = screen.getByRole('textbox', { name: 'Search the Quran' })
  await user.type(input, '1:8')
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter a valid chapter and verse reference.',
  )
  await user.clear(input)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('asks for a valid chapter and verse when the reference is malformed', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter a valid chapter and verse reference.',
  )
})

it('explains when the requested chapter is unavailable', async () => {
  server.use(
    http.get(chapterCatalogueEndpoint, () =>
      HttpResponse.json({
        items: [
          {
            id: 1,
            name: 'Al-Fātiḥah',
            arabic: 'الفاتحة',
            meaning: 'The Opening',
            verses: 7,
            place: 'Meccan',
          },
        ],
      }),
    ),
  )
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '2:255',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect(screen.getByRole('alert')).toHaveTextContent(
    'This chapter is unavailable in the current content.',
  )
})

it('shows a reference error for verse zero in an unavailable chapter', async () => {
  server.use(
    http.get(chapterCatalogueEndpoint, () =>
      HttpResponse.json({
        items: [
          {
            id: 1,
            name: 'Al-Fātiḥah',
            arabic: 'الفاتحة',
            meaning: 'The Opening',
            verses: 7,
            place: 'Meccan',
          },
        ],
      }),
    ),
  )
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '2:0',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter a valid chapter and verse reference.',
  )
})

it.each(['0:1', '115:1', '1:0', '1:287'])(
  'shows a reference error for %s',
  async (reference) => {
    const { user } = await renderReader()
    await user.click(screen.getByRole('button', { name: /^Search$/ }))
    await user.type(
      screen.getByRole('textbox', { name: 'Search the Quran' }),
      reference,
    )
    await user.click(screen.getByRole('button', { name: 'Search Quran' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a valid chapter and verse reference.',
    )
  },
)

it('loads and focuses a verse on an unloaded page', async () => {
  server.use(
    mockVersePage(({ request, params: { chapter } }) => {
      const params = new URL(request.url).searchParams
      if (chapter === '2' && params.get('page') === '13') {
        return HttpResponse.json({
          verses: [
            {
              number: 255,
              arabic: 'نص للاختبار',
              translationHtml: 'Verse 255.',
            },
          ],
          translationName: 'Translator',
          nextPage: null,
        })
      }
      return HttpResponse.json({
        verses: [
          { number: 1, arabic: 'نص للاختبار', translationHtml: 'Opening.' },
        ],
        translationName: 'Translator',
        nextPage: null,
      })
    }),
  )
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '2:255',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect((await screen.findByText('2:255')).closest('article')).toHaveFocus()
})

it('reports when a requested verse is missing from the loaded page', async () => {
  server.use(
    mockVersePage(() =>
      HttpResponse.json({
        verses: [{ number: 1, arabic: 'نص', translationHtml: 'Opening.' }],
        translationName: 'Translator',
        nextPage: null,
      }),
    ),
  )
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The requested verse is unavailable.',
  )
})
