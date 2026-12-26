import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../src/app/app'
import { http, HttpResponse } from 'msw'
import {
  server,
  chapterCatalogueEndpoint,
  mockVersePage,
} from '../src/test-server'
import { renderReader } from './quran-reader.test-render'

afterEach(() => window.history.pushState({}, '', '/'))

it('keeps the page number visible between icon-only verse controls', async () => {
  await renderReader()

  expect(screen.getByText('Page 1')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Previous verses' }),
  ).not.toHaveTextContent(/\S/)
  expect(
    screen.getByRole('button', { name: 'Next verses' }),
  ).not.toHaveTextContent(/\S/)
})

it('shows the Bismillah before chapter 2 only on its first page and omits it for chapters 1 and 9', async () => {
  server.use(
    mockVersePage(({ request }) => {
      const page = Number(new URL(request.url).searchParams.get('page'))
      return HttpResponse.json({
        verses: [
          {
            number: page === 1 ? 1 : 21,
            arabic: 'نص للاختبار',
            translationHtml: 'Translation.',
          },
        ],
        translationName: 'Translator',
        nextPage: page === 1 ? 2 : null,
      })
    }),
  )
  const { user } = await renderReader()
  const bismillah = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'
  expect(screen.getByRole('heading', { name: 'Al-Fātiḥah' })).toBeVisible()
  expect(screen.getByText('1:1')).toBeVisible()
  expect(screen.queryByText(bismillah)).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Chapters' }))
  await user.click(screen.getByRole('button', { name: /Al-Baqarah/ }))
  expect(screen.getByText(bismillah)).toBeVisible()
  await screen.findByText('Translation.')
  await user.click(screen.getByRole('button', { name: 'Next verses' }))
  expect(await screen.findByText('2:21')).toBeVisible()
  expect(screen.queryByText(bismillah)).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Chapters' }))
  await user.click(screen.getByRole('button', { name: /At-Tawbah/ }))
  expect(await screen.findByText('9:1')).toBeVisible()
  expect(screen.queryByText(bismillah)).not.toBeInTheDocument()
})

it('shows verse loading when changing chapters and the new translation when ready', async ({
  onTestFinished,
}) => {
  const { user } = await renderReader()
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  server.use(mockVersePage(() => pending.promise))
  await user.click(screen.getByRole('button', { name: /^NEXT/ }))

  expect(screen.getByRole('status')).toHaveTextContent('Loading verses…')
  expect(
    screen.getByRole('region', { name: 'Current chapter' }),
  ).not.toContainElement(screen.getByRole('status'))
  const verses = screen.getByRole('region', { name: 'Verses' })
  expect(verses).toHaveAttribute('aria-busy', 'true')
  expect(
    screen.queryByText('All praise is for Allah—Lord of all worlds,'),
  ).not.toBeInTheDocument()
  pending.resolve(
    HttpResponse.json({
      verses: [
        {
          number: 1,
          arabic: 'نص للاختبار',
          translationHtml: 'New chapter text.',
        },
      ],
      translationName: 'Translator',
      nextPage: null,
    }),
  )

  expect(await screen.findByText('New chapter text.')).toBeVisible()
  expect(verses).toHaveAttribute('aria-busy', 'false')
})

describe('Quran API content', () => {
  it('shows the API chapter and its verses with translation attribution', async () => {
    server.use(
      http.get(chapterCatalogueEndpoint, () =>
        HttpResponse.json({
          items: [
            {
              id: 112,
              name: 'Al-Ikhlas',
              arabic: 'الإخلاص',
              meaning: 'Sincerity',
              verses: 4,
              place: 'Meccan',
            },
          ],
        }),
      ),
      mockVersePage(() =>
        HttpResponse.json({
          verses: [
            {
              number: 1,
              arabic: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ',
              translationHtml: 'Say, “He is Allah—One.”',
            },
          ],
          translationName: 'Dr. Mustafa Khattab, The Clear Quran',
          nextPage: null,
        }),
      ),
    )
    window.history.pushState({}, '', '/quran/')
    render(<App />)
    expect(
      await screen.findByRole('heading', { name: 'Al-Ikhlas' }),
    ).toBeVisible()
    expect(await screen.findByText('Say, “He is Allah—One.”')).toBeVisible()
    expect(screen.getByText(/Dr. Mustafa Khattab/)).toBeVisible()
    expect(
      screen.queryByText('All praise is for Allah—Lord of all worlds,'),
    ).not.toBeInTheDocument()
  })
})

describe('Quran request recovery and pagination', () => {
  it('cancels the previous verse request when another chapter is opened', async () => {
    const olderRequest = new Promise<AbortSignal>((started) => {
      server.use(
        mockVersePage(async ({ request, params: { chapter } }) => {
          if (chapter === '1') {
            started(request.signal)
            await new Promise<void>((resolve) =>
              request.signal.addEventListener('abort', () => resolve(), {
                once: true,
              }),
            )
          }
          return HttpResponse.json({
            verses: [
              {
                number: 1,
                arabic: 'نص للاختبار',
                translationHtml: `Translation for chapter ${chapter}.`,
              },
            ],
            translationName: 'Verse translator',
            nextPage: null,
          })
        }),
      )
    })
    const user = userEvent.setup()
    window.history.pushState({}, '', '/quran/')
    render(<App />)
    const signal = await olderRequest

    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(screen.getByRole('button', { name: /Al-Baqarah/ }))

    expect(await screen.findByText('Translation for chapter 2.')).toBeVisible()
    expect(signal.aborted).toBe(true)
    expect(
      screen.queryByText('Translation for chapter 1.'),
    ).not.toBeInTheDocument()
  })

  it('lets readers retry chapter loading after an unavailable response', async () => {
    server.use(
      http.get(chapterCatalogueEndpoint, () =>
        HttpResponse.json({ error: 'private server detail' }, { status: 503 }),
      ),
    )
    window.history.pushState({}, '', '/quran/')
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Quran content is not configured yet.',
    )
    expect(screen.getByRole('heading', { name: 'Quran reader' })).toBeVisible()
    const reading = screen.getByRole('region', { name: 'Current chapter' })
    expect(reading).toHaveAttribute('aria-busy', 'false')
    expect(screen.queryByText(/private server detail/)).not.toBeInTheDocument()
    server.resetHandlers()
    await userEvent.click(
      screen.getByRole('button', { name: 'Retry chapters' }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Al-Fātiḥah' }),
    ).toBeVisible()
  })

  it('restores the reading page after browsing and focuses a saved verse on its page', async () => {
    const firstPageText = 'Al-Baqarah page 1 translation.'
    const secondPageText = 'Al-Baqarah page 2 translation.'

    server.use(
      mockVersePage(({ request, params: { chapter } }) => {
        const query = new URL(request.url).searchParams
        if (chapter !== '2') return

        const page = Number(query.get('page'))
        if (page !== 1 && page !== 2)
          return new HttpResponse(null, { status: 400 })

        return HttpResponse.json({
          verses: [
            {
              number: page === 1 ? 1 : 21,
              arabic: 'نص للاختبار',
              translationHtml: page === 1 ? firstPageText : secondPageText,
            },
          ],
          translationName: 'Dr. Mustafa Khattab, The Clear Quran',
          nextPage: page === 1 ? 2 : null,
        })
      }),
    )

    const { user } = await renderReader()
    expect(
      screen.getByText('All praise is for Allah—Lord of all worlds,'),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: /^NEXT/ }))
    expect(
      await screen.findByRole('heading', { name: 'Al-Baqarah' }),
    ).toBeVisible()
    await screen.findByText(firstPageText)
    await user.click(screen.getByRole('button', { name: 'Next verses' }))

    expect(await screen.findByText(secondPageText)).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Al-Baqarah' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(screen.getByRole('button', { name: 'Read' }))

    expect(screen.getByText(secondPageText)).toBeVisible()
    expect(screen.queryByText(firstPageText)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next verses' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Bookmark verse 21' }))
    await user.click(screen.getByRole('button', { name: 'Previous verses' }))
    await screen.findByText(firstPageText)
    await user.click(
      within(
        screen.getByRole('navigation', { name: 'Reader controls' }),
      ).getByRole('button', { name: /Bookmarks/ }),
    )
    await user.click(screen.getByRole('button', { name: 'Al-Baqarah 2:21' }))

    expect(
      await screen.findByRole('button', {
        name: 'Bookmark verse 21',
        pressed: true,
      }),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Bookmark verse 21' }),
    ).toHaveFocus()
    expect(screen.getByText('Page 2', { exact: true })).toBeVisible()
    expect(screen.getByText(secondPageText)).toBeVisible()
  })

  it('replaces old verses with an error and focuses the retried chapter', async () => {
    const { user } = await renderReader()
    server.use(mockVersePage(() => HttpResponse.json({}, { status: 502 })))
    await user.click(screen.getByRole('button', { name: /NEXT/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'temporarily unavailable',
    )
    expect(
      screen.queryByText('All praise is for Allah—Lord of all worlds,'),
    ).not.toBeInTheDocument()
    server.resetHandlers()

    await user.click(screen.getByRole('button', { name: 'Retry verses' }))

    expect(
      await screen.findByText('Test translation for chapter 2.'),
    ).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Al-Baqarah' })).toHaveFocus()
  })
})

describe('Translation attribution', () => {
  it('shows the supplied translation and translator attribution', async () => {
    server.use(
      mockVersePage(() =>
        HttpResponse.json({
          verses: [
            {
              number: 1,
              arabic: 'نص للاختبار',
              translationHtml: 'Pre-live English translation.',
            },
          ],
          translationName: 'M.A.S. Abdel Haleem',
          nextPage: null,
        }),
      ),
    )
    window.history.pushState({}, '', '/quran/')
    render(<App />)
    expect(
      await screen.findByText('Pre-live English translation.'),
    ).toBeVisible()
    expect(screen.getByText(/M.A.S. Abdel Haleem/)).toBeVisible()
    expect(screen.queryByText(/Dr. Mustafa Khattab/)).not.toBeInTheDocument()
  })
})
