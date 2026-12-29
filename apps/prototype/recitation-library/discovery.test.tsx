import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi, onTestFinished } from 'vitest'
import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { server, searchEndpoint } from '@prototype/src/test-server'

afterEach(() => window.history.replaceState(null, '', '/'))

async function openLibrary() {
  const user = userEvent.setup()
  renderAtPath(`${import.meta.env.BASE_URL}recitation-library/`)

  const input = await screen.findByRole('textbox', {
    name: /Search by reference/,
  })

  return { user, input }
}

function buildPage(verse: number, nextCursor: string | null = null) {
  return HttpResponse.json({
    status: 'ready',
    coverage: 'complete',
    nextCursor,
    items: [
      {
        chapter: 2,
        chapterName: 'Al-Baqarah',
        verse,
        arabic: 'الله',
        translation: 'His throne',
        translationName: 'Sample translation',
      },
    ],
  })
}

it('opens three recordings from an attributed second page and returns focus to that match', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (
        params.get('query') !== 'His throne' ||
        params.get('language') !== 'english'
      )
        return HttpResponse.error()

      return params.get('cursor') === 'more'
        ? buildPage(255)
        : buildPage(258, 'more')
    }),
  )

  const { user, input } = await openLibrary()

  await user.type(input, 'His throne{Enter}')
  await user.click(await screen.findByRole('button', { name: 'Next results' }))
  const match = await screen.findByRole('button', {
    name: /2:255.*Sample translation/,
  })
  await user.click(match)

  expect(location.search).toBe('?ref=2:255')
  expect(screen.getByRole('heading', { name: '3 recordings' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Play Sample A' })).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'Back to search results' }),
  )

  expect(match).toHaveFocus()
  expect(
    screen.getByRole('textbox', { name: /Search by reference/ }),
  ).toHaveValue('His throne')
})

it('retries a failed Arabic search and opens a match with zero recordings', async () => {
  const phrase = 'الله'
  server.use(
    http.get(searchEndpoint, () => HttpResponse.error(), { once: true }),
    http.get(searchEndpoint, ({ request }) => {
      const params = new URL(request.url).searchParams

      return params.get('language') === 'arabic' &&
        params.get('query') === phrase
        ? buildPage(258)
        : HttpResponse.error()
    }),
  )

  const { user, input } = await openLibrary()

  await user.type(input, `${phrase}{Enter}`)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Search is temporarily unavailable.',
  )

  await user.click(screen.getByRole('button', { name: 'Retry search' }))
  await user.click(await screen.findByRole('button', { name: /2:258/ }))

  expect(location.search).toBe('?ref=2:258')
  expect(screen.getByRole('heading', { name: '0 recordings' })).toBeVisible()
})

it('clears the no-match message on edit and shows Sample A for a direct reference', async () => {
  server.use(
    http.get(
      searchEndpoint,
      () =>
        HttpResponse.json({
          status: 'ready',
          coverage: 'complete',
          matchingAyahs: 0,
          items: [],
          nextCursor: null,
        }),
      { once: true },
    ),
  )

  const { user, input } = await openLibrary()

  await user.type(input, 'zzzzz{Enter}')

  expect(await screen.findByText('No matching ayat.')).toBeVisible()

  const search = screen.getByRole('textbox', { name: /Search by reference/ })
  await user.clear(search)

  expect(screen.queryByText('No matching ayat.')).toBeNull()

  await user.type(search, '2:255{Enter}')

  expect(screen.getByRole('button', { name: 'Play Sample A' })).toBeVisible()
})

it('expands a reciter by surah and keeps that list open after closing the player', async () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  onTestFinished(() => play.mockRestore())

  const { user } = await openLibrary()

  await user.click(screen.getByRole('button', { name: 'Reciters' }))
  const reciter = screen.getByRole('button', { name: 'Sample A 1 recording' })
  await user.click(reciter)

  expect(
    screen.getByRole('heading', { name: 'Al-Baqarah · 1 recording' }),
  ).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Play Sample B' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Play Sample A' }))
  await user.click(screen.getByRole('button', { name: /Open player/ }))
  await user.click(screen.getByRole('button', { name: 'Collapse player' }))

  expect(reciter).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('button', { name: 'Play Sample A' })).toBeVisible()
})

it('describes the supported languages and focuses the recordings heading when opening the kursi match', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) =>
      new URL(request.url).searchParams.get('query') === 'kursi'
        ? buildPage(255)
        : HttpResponse.error(),
    ),
  )

  const { user, input } = await openLibrary()

  expect(input).toHaveAccessibleDescription(/Arabic or English/)

  await user.type(input, 'kursi{Enter}')
  await user.click(await screen.findByRole('button', { name: /2:255/ }))

  expect(screen.getByRole('heading', { name: '3 recordings' })).toHaveFocus()
})
