import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, it } from 'vitest'
import qulPage from '../public/qul/p320.json'
import nextQulPage from '../public/qul/p321.json'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import type { StudyQuestion } from './study-question-client'
import {
  questions,
  renderStudyLibraryPage,
} from './test-utils/study-library-testing'

const searchEndpoint = new URL(
  '/functions/v1/quran-reader/v3/search',
  questions,
).href

function buildSearchResult(chapter: number, verse: number, arabic: string) {
  return {
    chapter,
    verse,
    chapterName: 'Fixture Surah',
    arabic,
    translation: 'Fixture translation.',
    translationName: 'Fixture translator',
  }
}

beforeEach(() => {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p320.json'), () => HttpResponse.json(qulPage)),
    http.get(
      getQulAssetUrl('p320.woff2'),
      () => new HttpResponse(null, { status: 404 }),
    ),
  )
})

function renderLinkedQuestion(
  passages: NonNullable<StudyQuestion['passages']>,
) {
  const question: StudyQuestion = {
    id: crypto.randomUUID(),
    question: 'How do these two openings differ?',
    answer: null,
    page: null,
    edition: null,
    surah: null,
    aayah: null,
    word: null,
    passages,
  }
  server.use(http.get(questions, () => HttpResponse.json([question])))

  return renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?question=${question.id}`,
  )
}

it('opens two labelled passages with their original Arabic wording', async () => {
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )

  const comparison = screen.getByRole('region', { name: 'Compare passages' })
  expect(
    within(comparison).getByRole('heading', { name: 'Compare passages' }),
  ).toHaveFocus()
  const first = await within(comparison).findByRole('region', {
    name: '20:118',
  })
  const second = within(comparison).getByRole('region', { name: '20:119' })

  expect(first).toHaveTextContent('إِنَّ لَكَ أَلَّا تَجُوعَ فِيهَا وَلَا تَعۡرَىٰ')
  expect(second).toHaveTextContent('وَأَنَّكَ لَا تَظۡمَؤُاْ فِيهَا وَلَا تَضۡحَىٰ')
})

it('labels the different words and leaves a shared phrase unmarked after an insertion', async () => {
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  const first = await screen.findByRole('region', { name: '20:118' })
  const second = screen.getByRole('region', { name: '20:119' })

  expect(
    within(first)
      .getAllByRole('group', { name: 'Different wording' })
      .map((word) => word.textContent),
  ).toEqual(['إِنَّ', 'لَكَ', 'أَلَّا', 'تَجُوعَ', 'تَعۡرَىٰ'])
  expect(
    within(second)
      .getAllByRole('group', { name: 'Different wording' })
      .map((word) => word.textContent),
  ).toEqual(['وَأَنَّكَ', 'لَا', 'تَظۡمَؤُاْ', 'تَضۡحَىٰ'])
})

it('conceals differing words for keyboard recall until they are revealed again', async () => {
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  await screen.findByRole('button', { name: 'Hide differences' })
  await user.tab()

  expect(screen.getByRole('button', { name: 'Hide differences' })).toHaveFocus()

  await user.keyboard('{Enter}')
  const first = screen.getByRole('region', { name: '20:118' })

  expect(first).toHaveTextContent('فِيهَا وَلَا')
  expect(first).not.toHaveTextContent('تَجُوعَ')
  expect(
    within(first).getAllByRole('img', { name: 'Hidden word' }),
  ).toHaveLength(5)
  expect(
    screen.getByRole('button', { name: 'Reveal differences' }),
  ).toHaveFocus()

  await user.keyboard('{Enter}')

  expect(first).toHaveTextContent('إِنَّ لَكَ أَلَّا تَجُوعَ فِيهَا وَلَا تَعۡرَىٰ')
})

it('initially offers five other matching passages from Al-Isrāʾ through An-Nās', async () => {
  const phrase = 'فيها ولا'
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const query = new URL(request.url).searchParams
      if (query.get('query') !== phrase || query.get('language') !== 'arabic')
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json({
        status: 'ready',
        coverage: 'complete',
        nextCursor: null,
        items: [
          buildSearchResult(1, 2, phrase),
          buildSearchResult(20, 118, phrase),
          buildSearchResult(20, 119, phrase),
          ...Array.from({ length: 6 }, (_, index) =>
            buildSearchResult(17, index + 2, phrase),
          ),
        ],
      })
    }),
  )
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  await user.type(
    await screen.findByRole('textbox', {
      name: 'Arabic phrase or passage reference',
    }),
    phrase,
  )
  await user.click(
    screen.getByRole('button', { name: 'Find similar passages' }),
  )

  const suggestions = await screen.findByRole('list', {
    name: 'Similar passages',
  })
  expect(
    within(suggestions)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['17:2', '17:3', '17:4', '17:5', '17:6'])
  expect(screen.getByText('Al-Isrāʾ through An-Nās')).toBeVisible()
})

it('shows more matching passages on request across search pages', async () => {
  const phrase = 'فيها ولا'
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const query = new URL(request.url).searchParams
      const cursor = query.get('cursor')
      if (query.get('query') !== phrase || (cursor && cursor !== 'second-page'))
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json({
        status: 'ready',
        coverage: 'complete',
        nextCursor: cursor ? null : 'second-page',
        items: cursor
          ? [buildSearchResult(17, 7, phrase)]
          : Array.from({ length: 5 }, (_, index) =>
              buildSearchResult(17, index + 2, phrase),
            ),
      })
    }),
  )
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  await user.type(
    await screen.findByRole('textbox', {
      name: 'Arabic phrase or passage reference',
    }),
    phrase,
  )
  await user.click(
    screen.getByRole('button', { name: 'Find similar passages' }),
  )
  const suggestions = await screen.findByRole('list', {
    name: 'Similar passages',
  })

  expect(
    within(suggestions).queryByRole('button', { name: '17:7' }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Show more passages' }))

  expect(
    await within(suggestions).findByRole('button', { name: '17:7' }),
  ).toHaveFocus()
  expect(within(suggestions).getAllByRole('button')).toHaveLength(6)
})

it('adds earlier matches when the learner widens the search and keeps the requested passage in view', async () => {
  const phrase = 'فيها ولا'
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(searchEndpoint, () =>
      HttpResponse.json({
        status: 'ready',
        coverage: 'complete',
        nextCursor: null,
        items: [
          buildSearchResult(2, 5, phrase),
          buildSearchResult(20, 117, phrase),
        ],
      }),
    ),
  )
  const { user } = renderLinkedQuestion([
    { surah: 1, start: 1, end: 1 },
    { surah: 20, start: 118, end: 118 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  const requested = await screen.findByRole('region', { name: '1:1' })
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic phrase or passage reference' }),
    phrase,
  )
  await user.click(
    screen.getByRole('button', { name: 'Find similar passages' }),
  )
  const suggestions = await screen.findByRole('list', {
    name: 'Similar passages',
  })

  expect(
    within(suggestions).queryByRole('button', { name: '2:5' }),
  ).not.toBeInTheDocument()

  await user.click(
    screen.getByRole('button', { name: 'Search the whole Qur’an' }),
  )

  expect(await screen.findByRole('button', { name: '2:5' })).toBeVisible()
  expect(requested).toHaveTextContent('بِسۡمِ')
})

it('compares a directly entered earlier reference without widening suggestions', async () => {
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  await screen.findByRole('region', { name: '20:118' })
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic phrase or passage reference' }),
    '١:١{Enter}',
  )

  expect(await screen.findByRole('region', { name: '1:1' })).toHaveTextContent(
    'بِسۡمِ',
  )
  expect(screen.getByRole('region', { name: '20:118' })).toBeVisible()
  expect(screen.getByText('Al-Isrāʾ through An-Nās')).toBeVisible()
})

it('compares two other saved passages when a question has three links', async () => {
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
    { surah: 1, start: 1, end: 1 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  const first = screen.getByRole('combobox', { name: 'First passage' })
  const second = screen.getByRole('combobox', { name: 'Second passage' })
  await user.selectOptions(first, '1:1')

  expect(await screen.findByRole('region', { name: '1:1' })).toBeVisible()
  expect(screen.getByRole('region', { name: '20:119' })).toBeVisible()

  await user.selectOptions(second, '20:118')

  expect(await screen.findByRole('region', { name: '20:118' })).toBeVisible()
  expect(screen.getByRole('region', { name: '1:1' })).toBeVisible()
  expect(
    screen.queryByRole('region', { name: '20:119' }),
  ).not.toBeInTheDocument()
})

it('keeps the existing comparison visible when a requested passage fails and retries that passage', async () => {
  server.use(
    http.get(
      getQulAssetUrl('p1.json'),
      () => new HttpResponse(null, { status: 503 }),
    ),
  )
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  const comparison = screen.getByRole('region', { name: 'Compare passages' })
  await within(comparison).findByRole('region', { name: '20:119' })
  await user.type(
    within(comparison).getByRole('textbox', {
      name: 'Arabic phrase or passage reference',
    }),
    '1:1{Enter}',
  )

  expect(await within(comparison).findByRole('alert')).toHaveTextContent(
    'Could not load passage 1:1.',
  )
  expect(
    within(comparison).getByRole('region', { name: '20:119' }),
  ).toBeVisible()

  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  await user.click(
    within(comparison).getByRole('button', { name: 'Retry comparison' }),
  )

  expect(
    await within(comparison).findByRole('region', { name: '1:1' }),
  ).toHaveTextContent('بِسۡمِ')
  expect(
    within(comparison).getByRole('heading', { name: 'Compare passages' }),
  ).toHaveFocus()
})

it('returns keyboard focus to the question’s comparison button when the comparison closes', async () => {
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])
  const open = await screen.findByRole('button', { name: 'Compare passages' })

  await user.click(open)
  await user.click(screen.getByRole('button', { name: 'Close comparison' }))

  expect(open).toHaveFocus()
  expect(
    screen.queryByRole('region', { name: 'Compare passages' }),
  ).not.toBeInTheDocument()
})

it('asks for an Arabic phrase or valid reference and keeps the comparison when the input is invalid', async () => {
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  const comparison = screen.getByRole('region', { name: 'Compare passages' })
  const input = within(comparison).getByRole('textbox', {
    name: 'Arabic phrase or passage reference',
  })
  await within(comparison).findByRole('region', { name: '20:118' })
  await user.type(input, '20:999{Enter}')

  expect(within(comparison).getByRole('alert')).toHaveTextContent(
    'Enter an Arabic phrase or a valid reference such as 20:118.',
  )
  expect(input).toHaveFocus()
  expect(
    within(comparison).getByRole('region', { name: '20:118' }),
  ).toBeVisible()
})

it('keeps aayahs in source order when a passage crosses a Mushaf page boundary', async () => {
  server.use(
    http.get(getQulAssetUrl('p321.json'), () => HttpResponse.json(nextQulPage)),
  )
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 125, end: 126 },
    { surah: 20, start: 119, end: 119 },
  ])
  const sourceText = [qulPage, nextQulPage].map((page, index) =>
    page.lines
      .flatMap((line) => line.tokens ?? [])
      .filter(({ ref }) => ref?.startsWith(`20:${125 + index}:`))
      .map(({ text }) => text)
      .join(' '),
  )

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  const passage = await screen.findByRole('region', { name: '20:125–126' })
  const aayahs = within(passage).getAllByRole('paragraph')

  expect(aayahs.map((aayah) => aayah.textContent)).toEqual(sourceText)
  expect(aayahs.map((aayah) => aayah.getAttribute('dir'))).toEqual([
    'rtl',
    'rtl',
  ])
})

it('reports unavailable passage text when the source omits a word in the middle of an aayah', async () => {
  server.use(
    http.get(getQulAssetUrl('p320.json'), () =>
      HttpResponse.json({
        ...qulPage,
        lines: qulPage.lines.map((line) =>
          line.tokens
            ? {
                ...line,
                tokens: line.tokens.filter(({ ref }) => ref !== '20:118:2'),
              }
            : line,
        ),
      }),
    ),
  )
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  const comparison = screen.getByRole('region', { name: 'Compare passages' })

  expect(await within(comparison).findByRole('alert')).toHaveTextContent(
    'Could not load the passage text.',
  )
  expect(
    within(comparison).queryByRole('region', { name: '20:118' }),
  ).not.toBeInTheDocument()
})
