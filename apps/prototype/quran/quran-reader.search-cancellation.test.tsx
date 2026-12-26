import { act, screen } from '@testing-library/react'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { HttpResponse } from 'msw'
import { server, mockVersePage } from '../src/test-server'
import { renderReader } from './quran-reader.test-render'

afterEach(() => window.history.pushState({}, '', '/'))

function delayVersePage() {
  const pending = Promise.withResolvers<void>()
  onTestFinished(() => pending.resolve())
  server.use(
    mockVersePage(async () => {
      await pending.promise

      return undefined
    }),
  )

  return pending.resolve
}

it('keeps focus on the chapter bookmark when a searched verse loads', async () => {
  const { user } = await renderReader()
  const release = delayVersePage()
  await user.click(screen.getByRole('button', { name: 'Search' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '2:1',
  )

  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  await user.tab()
  release()

  expect(await screen.findByText('2:1')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Bookmark this chapter' }),
  ).toHaveFocus()
})

async function openPendingBookmark() {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: 'Bookmark verse 1' }))
  await user.click(screen.getByRole('button', { name: /^NEXT/ }))
  await screen.findByText('2:1')
  await user.click(screen.getByRole('button', { name: 'Bookmarks' }))

  const release = delayVersePage()
  await user.click(screen.getByRole('button', { name: 'Al-Fātiḥah 1:1' }))

  return { user, release }
}

it('keeps focus on the chapter bookmark when a saved verse loads', async () => {
  const { user, release } = await openPendingBookmark()

  await user.tab()
  release()

  expect(await screen.findByText('1:1')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Bookmark this chapter' }),
  ).toHaveFocus()
})

it('keeps focus on the chapter heading after leaving a pending bookmark and returning to Read', async () => {
  const { user, release } = await openPendingBookmark()

  await user.click(screen.getByRole('button', { name: 'Chapters' }))
  await user.click(screen.getByRole('button', { name: 'Read' }))
  release()

  expect(await screen.findByText('1:1')).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Al-Fātiḥah' })).toHaveFocus()
})

it('cancels the earlier request and focuses the latest verse selection', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const started = Promise.withResolvers<Request>()
  server.use(
    mockVersePage(({ request, params: { chapter } }) => {
      if (chapter === '2') {
        started.resolve(request)
        return pending.promise
      }
      return HttpResponse.json({
        verses: [
          { number: 1, arabic: 'نص', translationHtml: 'First.' },
          { number: 3, arabic: 'نص', translationHtml: 'Third.' },
        ],
        translationName: 'Translator',
        nextPage: null,
      })
    }),
  )
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  const input = screen.getByRole('textbox', { name: 'Search the Quran' })
  await user.type(input, '2:255')
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  const earlierRequest = await started.promise
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.clear(screen.getByRole('textbox', { name: 'Search the Quran' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect((await screen.findByText('1:3')).closest('article')).toHaveFocus()
  expect(earlierRequest.signal.aborted).toBe(true)
  await act(async () => {
    pending.resolve(
      HttpResponse.json({
        verses: [{ number: 255, arabic: 'نص', translationHtml: 'Older.' }],
        translationName: 'Translator',
        nextPage: null,
      }),
    )
  })
  expect(screen.queryByText('Older.')).not.toBeInTheDocument()
})

it('cancels a pending verse jump when a chapter is selected', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const started = Promise.withResolvers<Request>()
  server.use(
    mockVersePage(({ request, params: { chapter } }) => {
      if (chapter === '2') {
        started.resolve(request)
        return pending.promise
      }
      return HttpResponse.json({
        verses: [{ number: 1, arabic: 'نص', translationHtml: 'Opening.' }],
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
  const earlierRequest = await started.promise
  await user.click(screen.getByRole('button', { name: 'Chapters' }))
  await user.click(screen.getByRole('button', { name: /Al-Fātiḥah/ }))
  expect(await screen.findByText('Opening.')).toBeVisible()
  expect(earlierRequest.signal.aborted).toBe(true)
  expect(
    screen.queryByText('The requested verse is unavailable.'),
  ).not.toBeInTheDocument()
  await act(async () => {
    pending.resolve(
      HttpResponse.json({
        verses: [{ number: 255, arabic: 'نص', translationHtml: 'Older.' }],
        translationName: 'Translator',
        nextPage: null,
      }),
    )
  })
  expect(screen.queryByText('Older.')).not.toBeInTheDocument()
})

it('leaves the verse unhighlighted after switching chapters during a jump', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const started = Promise.withResolvers<Request>()
  server.use(
    mockVersePage(({ request, params: { chapter } }) => {
      if (chapter === '2') {
        started.resolve(request)

        return pending.promise
      }

      return HttpResponse.json({
        verses: [{ number: 1, arabic: 'نص', translationHtml: 'Opening.' }],
        translationName: 'Translator',
        nextPage: null,
      })
    }),
  )
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '2:1',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  const earlierRequest = await started.promise

  await user.click(screen.getByRole('button', { name: 'Chapters' }))
  await user.click(screen.getByRole('button', { name: /Al-Fātiḥah/ }))
  const verse = (await screen.findByText('1:1')).closest('article')
  await act(async () => {
    pending.resolve(
      HttpResponse.json({
        verses: [{ number: 1, arabic: 'نص', translationHtml: 'Older.' }],
        translationName: 'Translator',
        nextPage: null,
      }),
    )
  })

  expect(earlierRequest.signal.aborted).toBe(true)
  expect(verse).not.toHaveClass('bg-ui-background')
  expect(screen.queryByText('Older.')).not.toBeInTheDocument()
})

it('cancels a pending verse jump when the reader changes page', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const started = Promise.withResolvers<Request>()
  server.use(
    mockVersePage(({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('page') === '13') {
        started.resolve(request)
        return pending.promise
      }
      return HttpResponse.json({
        verses: [
          {
            number: params.get('page') === '12' ? 221 : 1,
            arabic: 'نص',
            translationHtml: 'Current page.',
          },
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
  const earlierRequest = await started.promise
  await user.click(screen.getByRole('button', { name: 'Previous verses' }))
  expect(await screen.findByText('2:221')).toBeVisible()
  expect(earlierRequest.signal.aborted).toBe(true)
  expect(
    screen.queryByText('The requested verse is unavailable.'),
  ).not.toBeInTheDocument()
  await act(async () => {
    pending.resolve(
      HttpResponse.json({
        verses: [{ number: 255, arabic: 'نص', translationHtml: 'Older.' }],
        translationName: 'Translator',
        nextPage: null,
      }),
    )
  })
})

it('leaves the target verse unhighlighted when revisiting a cancelled jump', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const secondPage = vi
    .fn()
    .mockReturnValueOnce(pending.promise)
    .mockImplementation(() =>
      HttpResponse.json({
        verses: [{ number: 21, arabic: 'نص', translationHtml: 'Page two.' }],
        translationName: 'Translator',
        nextPage: null,
      }),
    )
  server.use(
    mockVersePage(({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('page') === '2') return secondPage()
      return HttpResponse.json({
        verses: [{ number: 1, arabic: 'نص', translationHtml: 'First page.' }],
        translationName: 'Translator',
        nextPage: 2,
      })
    }),
  )
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '2:21',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  await user.click(screen.getByRole('button', { name: 'Previous verses' }))
  await screen.findByText('2:1')
  await user.click(screen.getByRole('button', { name: 'Next verses' }))
  expect((await screen.findByText('2:21')).closest('article')).not.toHaveClass(
    'bg-ui-background',
  )
  await act(async () => {
    pending.resolve(
      HttpResponse.json({
        verses: [
          { number: 21, arabic: 'نص', translationHtml: 'Old response.' },
        ],
        translationName: 'Translator',
        nextPage: null,
      }),
    )
  })
})

it('cancels a pending search jump when a bookmark is opened', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const started = Promise.withResolvers<Request>()
  server.use(
    mockVersePage(({ request, params: { chapter } }) => {
      if (chapter === '2') {
        started.resolve(request)
        return pending.promise
      }
      return HttpResponse.json({
        verses: [{ number: 1, arabic: 'نص', translationHtml: 'Opening.' }],
        translationName: 'Translator',
        nextPage: null,
      })
    }),
  )
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: 'Bookmark verse 1' }))
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '2:255',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  const earlierRequest = await started.promise
  await user.click(screen.getByRole('button', { name: 'Bookmarks' }))
  await user.click(screen.getByRole('button', { name: /Al-Fātiḥah 1:1/ }))
  expect(
    await screen.findByRole('button', { name: 'Bookmark verse 1' }),
  ).toHaveFocus()
  expect(earlierRequest.signal.aborted).toBe(true)
  await act(async () => {
    pending.resolve(
      HttpResponse.json({
        verses: [{ number: 255, arabic: 'نص', translationHtml: 'Older.' }],
        translationName: 'Translator',
        nextPage: null,
      }),
    )
  })
  expect(screen.queryByText('Older.')).not.toBeInTheDocument()
})
