import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi, onTestFinished } from 'vitest'
import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import {
  server,
  searchEndpoint,
  chapterCatalogueEndpoint,
} from '@prototype/src/test-server'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import type { SearchResult } from '@scratch-pages/api-contracts/quran-search'

afterEach(() => window.history.replaceState(null, '', '/'))

it('marks the surah list busy until the chapter choices appear', async () => {
  const response = Promise.withResolvers<Response>()
  onTestFinished(() => response.resolve(HttpResponse.error()))

  server.use(http.get(chapterCatalogueEndpoint, () => response.promise))

  renderAtPath(`${import.meta.env.BASE_URL}recitation-library/`)

  expect(
    await screen.findByRole('region', { name: 'Surahs', busy: true }),
  ).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent('Loading surahs')

  response.resolve(HttpResponse.json({ items: chapters }))

  expect(
    await screen.findByRole('button', { name: /Al-Baqarah/ }),
  ).toBeVisible()
  expect(screen.queryByRole('region', { busy: true })).toBeNull()
})

async function openLibrary() {
  const user = userEvent.setup()
  renderAtPath(`${import.meta.env.BASE_URL}recitation-library/`)

  const input = await screen.findByRole('textbox', {
    name: /Search by reference/,
  })

  return { user, input }
}

function buildPage(
  verse: number,
  nextCursor: string | null = null,
  text: Partial<SearchResult> = {},
  ...more: SearchResult[]
) {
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
        ...text,
      },
      ...more,
    ],
  })
}

it('shows the aayah opening, an ellipsis and the highlighted Arabic phrase with its original marks and context', async () => {
  const phrase = 'سِنَةٌ وَلَا نَوْمٌ'
  const arabic = `اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ لَا تَأْخُذُهُ ${phrase} لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ`
  server.use(http.get(searchEndpoint, () => buildPage(255, null, { arabic })))
  const { user, input } = await openLibrary()

  await user.type(input, 'سنة ولا نوم{Enter}')

  const match = await screen.findByRole('button', { name: /2:255/ })

  expect(match).toHaveTextContent(`اللَّهُ لَا … لَا تَأْخُذُهُ ${phrase} لَهُ مَا فِي …`)
  expect(screen.getByRole('mark')).toHaveTextContent(phrase)
  expect(match).toHaveTextContent('Sample translation')
})

it('centres the Arabic excerpt on the occurrence identified by the Reader', async () => {
  const arabic = 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ لَا تَأْخُذُهُ سِنَةٌ'
  const start = arabic.lastIndexOf('لَا')
  const arabicMatches = [{ start, end: start + 'لَا'.length }]
  server.use(
    http.get(searchEndpoint, () =>
      buildPage(255, null, { arabic, arabicMatches }),
    ),
  )

  const { user, input } = await openLibrary()

  await user.type(input, 'لا{Enter}')

  const match = await screen.findByRole('button', { name: /2:255/ })

  expect(match).toHaveTextContent('… الْحَيُّ الْقَيُّومُ لَا تَأْخُذُهُ سِنَةٌ')
  expect(screen.getByRole('mark')).toHaveTextContent('لَا')
})

it('includes only a short opening in the button name when the translation has no literal match', async () => {
  const translation =
    'No sleep or slumber overtakes Him. The rest continues here.'

  server.use(
    http.get(searchEndpoint, () => buildPage(255, null, { translation })),
  )

  const { user, input } = await openLibrary()

  await user.type(input, 'الله{Enter}')

  const match = await screen.findByRole('button', { name: /2:255/ })

  expect(match).toHaveAccessibleName(
    /No sleep or slumber overtakes Him\.\s… Sample translation/,
  )
})

it('shows the English match late in a translation with context and credit', async () => {
  const translation =
    'The earlier words are outside the excerpt. Here is His throne, with more words after the match.'

  server.use(
    http.get(searchEndpoint, () => buildPage(255, null, { translation })),
  )

  const { user, input } = await openLibrary()

  await user.type(input, 'his throne{Enter}')

  const match = await screen.findByRole('button', { name: /2:255/ })

  expect(match).toHaveTextContent(
    'The earlier … Here is His throne, with more words …',
  )
  expect(screen.getByRole('mark')).toHaveTextContent('His throne')
  expect(match).toHaveTextContent('Sample translation')
})

it('pairs His throne at 2:255 with the matching Arabic words and keeps the pause with its context', async () => {
  const arabic = 'إِلَّا بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ ۖ وَلَا يَـُٔودُهُۥ'
  server.use(http.get(searchEndpoint, () => buildPage(255, null, { arabic })))
  const { user, input } = await openLibrary()

  await user.type(input, 'His throne{Enter}')

  const match = await screen.findByRole('button', { name: /2:255/ })

  expect(match).toHaveTextContent(
    'إِلَّا بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ ۖ وَلَا …',
  )
})

it('highlights both forms of kursi at 38:34 and keeps the opening and nearby words', async () => {
  const arabic = 'وَلَقَدْ فَتَنَّا سُلَيْمَـٰنَ وَأَلْقَيْنَا عَلَىٰ كُرْسِيِّهِۦ جَسَدًا ثُمَّ أَنَابَ'
  const translation =
    'We certainly tested Solomon, reducing him to a mere skeleton on his throne.'

  server.use(
    http.get(searchEndpoint, () =>
      buildPage(34, null, {
        chapter: 38,
        chapterName: 'Sad',
        arabic,
        translation,
      }),
    ),
  )

  const { user, input } = await openLibrary()

  await user.type(input, 'kursi{Enter}')

  const match = await screen.findByRole('button', { name: /Sad 38:34/ })

  expect(match).toHaveTextContent('وَلَقَدْ فَتَنَّا … وَأَلْقَيْنَا عَلَىٰ كُرْسِيِّهِۦ جَسَدًا')
  expect(match).toHaveTextContent('We certainly … skeleton on his throne.')
  expect(
    within(match)
      .getAllByRole('mark')
      .map((mark) => mark.textContent),
  ).toEqual(['كُرْسِيِّهِۦ', 'his throne.'])
})

it('shows the Arabic and English words for throne in context at 27:26 for kursi', async () => {
  const arabic = 'ٱللَّهُ لَآ إِلَـٰهَ إِلَّا هُوَ رَبُّ ٱلْعَرْشِ ٱلْعَظِيمِ'
  const translation = 'He is the Lord of the mighty throne.’'

  server.use(
    http.get(searchEndpoint, () =>
      buildPage(26, null, {
        chapter: 27,
        chapterName: 'An-Naml',
        arabic,
        translation,
      }),
    ),
  )

  const { user, input } = await openLibrary()

  await user.type(input, 'kursi{Enter}')

  const match = await screen.findByRole('button', { name: /27:26/ })

  expect(match).toHaveTextContent('ٱللَّهُ لَآ … هُوَ رَبُّ ٱلْعَرْشِ ٱلْعَظِيمِ')
  expect(match).toHaveTextContent('He is … the mighty throne.’')
  expect(
    within(match)
      .getAllByRole('mark')
      .map((mark) => mark.textContent),
  ).toEqual(['ٱلْعَرْشِ', 'throne.’'])
})

it.each([
  { verse: 23, word: 'عَرْشٌ' },
  { verse: 38, word: 'بِعَرْشِهَا' },
  { verse: 41, word: 'عَرْشَهَا' },
  { verse: 42, word: 'عَرْشُكِ' },
])(
  'highlights the whole Arabic word for throne at 27:$verse',
  async ({ verse, word }) => {
    server.use(
      http.get(searchEndpoint, () =>
        buildPage(verse, null, {
          chapter: 27,
          chapterName: 'An-Naml',
          arabic: word,
          translation: 'throne',
        }),
      ),
    )

    const { user, input } = await openLibrary()

    await user.type(input, 'throne{Enter}')

    const match = await screen.findByRole('button', { name: /An-Naml/ })

    expect(
      within(match)
        .getAllByRole('mark')
        .map((mark) => mark.textContent),
    ).toEqual([word, 'throne'])
  },
)

it('omits unrelated suggestions for kursi while keeping the Arabic match and next page', async () => {
  server.use(
    http.get(searchEndpoint, () =>
      buildPage(
        255,
        'more',
        { arabic: 'وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ' },
        {
          chapter: 3,
          verse: 2,
          chapterName: "Ali 'Imran",
          arabic: 'ٱللَّهُ لَآ إِلَـٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ',
          translation: 'God: there is no god but Him, the Ever Living.',
          translationName: 'Sample translation',
        },
      ),
    ),
  )

  const { user, input } = await openLibrary()

  await user.type(input, 'Kursi{Enter}')

  const match = await screen.findByRole('button', { name: /2:255/ })

  expect(within(match).getByText('كُرْسِيُّهُ')).toBeVisible()
  expect(screen.queryByRole('button', { name: /3:2/ })).toBeNull()
  expect(screen.getByRole('button', { name: 'Next results' })).toBeVisible()
})

it('marks the search results busy while waiting and clears the busy state on arrival', async () => {
  const response = Promise.withResolvers<Response>()
  onTestFinished(() => response.resolve(HttpResponse.error()))

  server.use(http.get(searchEndpoint, () => response.promise))
  const { user, input } = await openLibrary()

  await user.type(input, 'His throne{Enter}')

  const results = screen.getByRole('region', {
    name: 'Search results',
    busy: true,
  })

  expect(results).toHaveTextContent('Searching')

  response.resolve(buildPage(255))

  expect(await screen.findByRole('button', { name: /2:255/ })).toBeVisible()
  expect(results).toHaveAttribute('aria-busy', 'false')
})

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

it.each(['zzzzz', 'kursi'])(
  'clears the no-match message for %s on edit and shows Sample A at 2:255',
  async (query) => {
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

    await user.type(input, `${query}{Enter}`)

    expect(await screen.findByText('No matching ayat.')).toBeVisible()

    const search = screen.getByRole('textbox', { name: /Search by reference/ })
    await user.clear(search)

    expect(screen.queryByText('No matching ayat.')).toBeNull()

    await user.type(search, '2:255{Enter}')

    expect(screen.getByRole('button', { name: 'Play Sample A' })).toBeVisible()
  },
)

function trackWordSearch() {
  const searched = vi.fn(() => HttpResponse.error())
  server.use(http.get(searchEndpoint, searched))

  return searched
}

it('keeps Add a recording outside the library views and only marks the current view as pressed', async () => {
  const { user } = await openLibrary()
  const views = within(screen.getByRole('group', { name: 'Library views' }))
  const add = screen.getByRole('button', { name: 'Add a recording' })

  await user.click(views.getByRole('button', { name: 'Reciters' }))

  expect(views.getByRole('button', { pressed: true })).toHaveAccessibleName(
    'Reciters',
  )
  expect(views.queryByRole('button', { name: 'Add a recording' })).toBeNull()
  expect(add).toHaveAttribute('aria-haspopup', 'dialog')

  await user.click(views.getByRole('button', { name: 'Recordings' }))

  expect(views.getByRole('button', { pressed: true })).toHaveAccessibleName(
    'Recordings',
  )
})

it('opens an exact reciter name from the opening field without sending it to Quran search', async () => {
  const searched = trackWordSearch()
  const { user, input } = await openLibrary()

  await user.type(input, 'sample a{Enter}')

  expect(screen.getByRole('button', { name: 'Play Sample A' })).toBeVisible()
  expect(screen.queryByRole('button', { name: /Sample [BC]/ })).toBeNull()
  expect(searched).not.toHaveBeenCalled()
})

it('filters reciters by the whole phrase locally and opens only the submitted name from an aayah', async () => {
  const searched = trackWordSearch()
  const { user, input } = await openLibrary()

  await user.type(input, '2:255{Enter}')
  await user.click(screen.getByRole('button', { name: 'Reciters' }))
  const find = screen.getByRole('textbox', { name: 'Find a reciter' })
  await user.type(find, 'sample reader{Enter}')

  expect(screen.getByText('No matching reciters.')).toBeVisible()
  expect(screen.queryByRole('button', { name: /Sample [ABC]/ })).toBeNull()

  await user.clear(find)
  await user.type(find, 'sample b{Enter}')

  expect(screen.getByRole('button', { name: 'Play Sample B' })).toBeVisible()
  expect(screen.queryByRole('button', { name: /Sample [AC]/ })).toBeNull()
  expect(searched).not.toHaveBeenCalled()
})

it('shows only the selected reciter through player dismissal and restores the other names on collapse', async () => {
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
  expect(
    screen.queryByRole('button', { name: 'Sample B 1 recording' }),
  ).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Play Sample A' }))
  await user.click(screen.getByRole('button', { name: /Open player/ }))
  await user.click(screen.getByRole('button', { name: 'Collapse player' }))

  expect(reciter).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('button', { name: 'Play Sample A' })).toBeVisible()

  await user.click(reciter)

  expect(
    screen.getByRole('button', { name: 'Sample B 1 recording' }),
  ).toBeVisible()
})

it('describes the supported languages, highlights the kursi match in both scripts and focuses the recordings heading on selection', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) =>
      new URL(request.url).searchParams.get('query') === 'kursi'
        ? buildPage(255, null, {
            arabic: 'بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ',
            translation: 'His throne extends over the heavens and the earth.',
          })
        : HttpResponse.error(),
    ),
  )

  const { user, input } = await openLibrary()

  expect(input).toHaveAccessibleDescription(/Arabic or English/)

  await user.type(input, 'kursi{Enter}')
  const result = await screen.findByRole('button', { name: /2:255/ })

  expect(screen.getAllByRole('mark').map((mark) => mark.textContent)).toEqual([
    'كُرْسِيُّهُ',
    'His throne',
  ])

  await user.click(result)

  expect(screen.getByRole('heading', { name: '3 recordings' })).toHaveFocus()
})
