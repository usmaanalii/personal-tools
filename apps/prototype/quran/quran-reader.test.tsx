import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../src/app/app'
import { http, HttpResponse } from 'msw'
import { server, quranEndpoint } from '../src/test-server'
import { renderReader } from './quran-reader.test-render'

afterEach(() => window.history.pushState({}, '', '/'))

it('opens Read by default and shows only the selected destination', async () => {
  const { user } = await renderReader()
  const controls = within(
    screen.getByRole('navigation', { name: 'Reader controls' }),
  )
  expect(
    controls.getByRole('button', { name: 'Read', pressed: true }),
  ).toBeVisible()
  expect(
    screen.queryByRole('heading', { name: /^Chapters/ }),
  ).not.toBeInTheDocument()
  expect(screen.queryByText('A moment with the Quran.')).not.toBeInTheDocument()

  await user.click(controls.getByRole('button', { name: 'Chapters' }))
  expect(screen.getByRole('heading', { name: /^Chapters/ })).toHaveFocus()
  expect(
    screen.queryByRole('region', { name: 'Verses' }),
  ).not.toBeInTheDocument()
  await user.click(controls.getByRole('button', { name: 'Read' }))
  expect(screen.getByRole('region', { name: 'Verses' })).toBeVisible()
})

it('shows the saved verse and focuses Bookmarks when Bookmarks is selected', async () => {
  const { user } = await renderReader()
  const header = within(
    screen.getByRole('navigation', { name: 'Reader controls' }),
  )
  expect(
    header.getByRole('button', { name: 'Read', pressed: true }),
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Bookmark verse 1' }))
  await user.click(header.getByRole('button', { name: /Bookmarks/ }))
  expect(screen.getByRole('heading', { name: 'Bookmarks 1' })).toHaveFocus()
  expect(screen.getByRole('button', { name: /Al-Fātiḥah 1:1/ })).toBeVisible()
})

it('keeps the reader shell visible and shows chapter loading', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  server.use(http.get(`${quranEndpoint}/chapters`, () => pending.promise))
  window.history.pushState({}, '', '/quran/')
  render(<App />)

  expect(await screen.findByText('Loading chapters…')).toHaveAttribute(
    'role',
    'status',
  )
  expect(screen.getByRole('heading', { name: 'Quran reader' })).toBeVisible()
  expect(screen.getByRole('region', { name: 'Sources' })).toBeVisible()
  const reading = screen.getByRole('region', { name: 'Current chapter' })
  expect(reading).toHaveAttribute('aria-busy', 'true')
  expect(within(reading).queryByRole('button')).not.toBeInTheDocument()
})

it('opens Al-Baqarah at the beginning when selected in Chapters', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: 'Chapters' }))
  await user.click(screen.getByRole('button', { name: /Al-Baqarah/ }))
  expect(
    await screen.findByRole('heading', { name: 'Al-Baqarah' }),
  ).toHaveFocus()
  expect(screen.getByText('Page 1')).toBeVisible()
})

it('shows the Bismillah before chapter 2 only on its first page and omits it for chapters 1 and 9', async () => {
  server.use(
    http.get(`${quranEndpoint}/verses`, ({ request }) => {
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
  server.use(http.get(`${quranEndpoint}/verses`, () => pending.promise))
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

describe('Quran reader bookmarks', () => {
  it('marks Bookmarks as the selected Reader destination', async () => {
    const { user } = await renderReader()
    expect(
      screen.getByRole('button', { name: 'Read', pressed: true }),
    ).toBeVisible()
    await user.click(
      screen.getByRole('button', { name: /Bookmarks/, pressed: false }),
    )
    expect(
      screen.getByRole('button', { name: /Bookmarks/, pressed: true }),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Read', pressed: false }),
    ).toBeVisible()
    expect(
      screen.getByText('Your saved verses will find a home here.'),
    ).toBeVisible()
  })

  it('marks the verse bookmark as pressed when Bookmark verse is selected', async () => {
    const { user } = await renderReader()
    const bookmark = screen.getByRole('button', { name: 'Bookmark verse 1' })

    expect(bookmark).toHaveAttribute('aria-pressed', 'false')
    await user.click(bookmark)
    expect(bookmark).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps verse bookmarks with the same verse number in separate chapters', async () => {
    const { user } = await renderReader()
    await user.click(screen.getByRole('button', { name: 'Bookmark verse 1' }))
    await user.click(screen.getByRole('button', { name: /^NEXT/ }))

    const otherBookmark = await screen.findByRole('button', {
      name: 'Bookmark verse 1',
      pressed: false,
    })
    await user.click(otherBookmark)
    await user.click(screen.getByRole('button', { name: 'Bookmarks' }))

    expect(screen.getByRole('heading', { name: 'Bookmarks 2' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Al-Fātiḥah 1:1' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Al-Baqarah 2:1' })).toBeVisible()
  })
})

describe('Quran reader chapter search', () => {
  it('clears the filter when the search toggle closes the field', async () => {
    const { user } = await renderReader()
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    const toggle = screen.getByRole('button', { name: 'Search chapters' })
    await user.click(toggle)
    await user.type(
      screen.getByRole('textbox', { name: 'Search chapters' }),
      'unknown chapter',
    )
    await user.click(toggle)
    expect(
      screen.queryByRole('textbox', { name: 'Search chapters' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Al-Fātiḥah/ })).toBeVisible()
  })

  it('shows no matching chapters and retains the query when changing views', async () => {
    const { user } = await renderReader()
    const url = window.location.href
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(screen.getByRole('button', { name: 'Search chapters' }))
    await user.type(
      screen.getByRole('textbox', { name: 'Search chapters' }),
      'unknown chapter',
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      'No chapters match this search.',
    )
    await user.click(
      within(
        screen.getByRole('navigation', { name: 'Reader controls' }),
      ).getByRole('button', { name: /Bookmarks/ }),
    )
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    expect(
      screen.getByRole('textbox', { name: 'Search chapters' }),
    ).toHaveValue('unknown chapter')
    expect(window.location.href).toBe(url)
  })

  it('returns focus to Search chapters and clears the query when search is closed', async () => {
    const { user } = await renderReader()
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    const toggle = screen.getByRole('button', { name: 'Search chapters' })
    await user.click(toggle)
    await user.type(
      screen.getByRole('textbox', { name: 'Search chapters' }),
      'Yūnus',
    )
    await user.click(screen.getByRole('button', { name: 'Close search' }))

    expect(toggle).toHaveFocus()
    await user.click(toggle)
    expect(
      screen.getByRole('textbox', { name: 'Search chapters' }),
    ).toHaveValue('')
    expect(screen.getByRole('button', { name: /Al-Fātiḥah/ })).toBeVisible()
  })

  it('shows matching chapters when a chapter name is entered in Search chapters', async () => {
    const { user } = await renderReader()

    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(screen.getByRole('button', { name: 'Search chapters' }))
    const search = screen.getByRole('textbox', { name: 'Search chapters' })
    await user.type(search, 'Yūnus')

    expect(screen.getByRole('button', { name: /Yūnus/ })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /Al-Fātiḥah/ }),
    ).not.toBeInTheDocument()
  })
})

describe('Quran reader chapter navigation', () => {
  it('shows the next available chapter when Next is selected', async () => {
    const { user } = await renderReader()

    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(screen.getByRole('button', { name: /Yūnus/ }))
    await user.click(screen.getByRole('button', { name: /NEXT/ }))

    expect(screen.getByRole('heading', { name: 'Al-Kahf' })).toBeVisible()
    expect(await screen.findByText('18:1')).toBeVisible()
  })
})

describe('Quran reader chapter bookmark', () => {
  it('keeps a saved chapter tied to its original chapter after reading another', async () => {
    const { user } = await renderReader()
    await user.click(
      screen.getByRole('button', { name: 'Bookmark this chapter' }),
    )
    await user.click(screen.getByRole('button', { name: /^NEXT/ }))
    expect(
      screen.getByRole('button', {
        name: 'Bookmark this chapter',
        pressed: false,
      }),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Bookmarks' }))
    await user.click(screen.getByRole('button', { name: /Al-Fātiḥah/ }))
    expect(screen.getByRole('heading', { name: 'Al-Fātiḥah' })).toHaveFocus()
    expect(
      screen.getByRole('button', {
        name: 'Bookmark this chapter',
        pressed: true,
      }),
    ).toBeVisible()
  })

  it('marks the chapter bookmark as pressed when Bookmark this chapter is selected', async () => {
    const { user } = await renderReader()

    const bookmark = screen.getByRole('button', {
      name: 'Bookmark this chapter',
      pressed: false,
    })
    await user.click(bookmark)

    expect(
      screen.getByRole('button', {
        name: 'Bookmark this chapter',
        pressed: true,
      }),
    ).toBeVisible()
  })
})

describe('Quran reader saved verse removal', () => {
  it('shows the empty bookmarks message when the last saved verse is unbookmarked', async () => {
    const { user } = await renderReader()

    await user.click(screen.getByRole('button', { name: 'Bookmark verse 1' }))
    await user.click(
      within(
        screen.getByRole('navigation', { name: 'Reader controls' }),
      ).getByRole('button', { name: /Bookmarks/ }),
    )
    await user.click(screen.getByRole('button', { name: /Al-Fātiḥah 1:1/ }))
    await user.click(
      screen.getByRole('button', { name: 'Bookmark verse 1', pressed: true }),
    )

    expect(
      screen.getByRole('button', { name: 'Bookmark verse 1', pressed: false }),
    ).toBeVisible()
    await user.click(
      within(
        screen.getByRole('navigation', { name: 'Reader controls' }),
      ).getByRole('button', { name: 'Bookmarks' }),
    )
    expect(
      screen.getByText('Your saved verses will find a home here.'),
    ).toBeVisible()
  })
})

describe('Quran API content', () => {
  it('shows the API chapter and its verses with translation attribution', async () => {
    server.use(
      http.get(`${quranEndpoint}/chapters`, () =>
        HttpResponse.json({
          chapters: [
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
      http.get(`${quranEndpoint}/verses`, () =>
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
        http.get(`${quranEndpoint}/verses`, async ({ request }) => {
          const chapter = new URL(request.url).searchParams.get('chapter')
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
      http.get(`${quranEndpoint}/chapters`, () =>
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
      http.get(`${quranEndpoint}/verses`, ({ request }) => {
        const query = new URL(request.url).searchParams
        if (query.get('chapter') !== '2') return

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

  it('hides old verses when a new chapter fails and lets readers retry', async () => {
    const { user } = await renderReader()
    server.use(
      http.get(`${quranEndpoint}/verses`, () =>
        HttpResponse.json({}, { status: 502 }),
      ),
    )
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
  })
})

describe('Translation attribution', () => {
  it('shows the supplied translation and translator attribution', async () => {
    server.use(
      http.get(`${quranEndpoint}/verses`, () =>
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
