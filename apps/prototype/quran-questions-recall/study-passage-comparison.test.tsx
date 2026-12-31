import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, it } from 'vitest'
import passages from 'virtual:study-passages'
import { normalizePassageText } from '@prototype/src/features/study/study-search-text'
import { SearchPageResponseSchema } from '@scratch-pages/api-contracts/quran-search'
import qulPage from '../public/qul/p320.json'
import nextQulPage from '../public/qul/p321.json'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import {
  questions,
  openQuestionTools,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'

const searchEndpoint = new URL(
  '/functions/v1/quran-reader/v3/search',
  questions,
).href

function buildSearchResult([reference, arabic]: (typeof passages)[number]) {
  const [chapter, verse] = reference.split(':').map(Number)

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
  edition?: Parameters<typeof renderQuranQuestionsRecallPage>[1],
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

  return renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${question.id}`,
    edition,
  )
}

it('opens two labelled passages with their original Arabic wording', async () => {
  server.use(
    http.get(
      getQulAssetUrl('p320.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
    http.get(getQulAssetUrl('p320.json', 'qul'), () =>
      HttpResponse.json(qulPage),
    ),
  )

  const { user } = renderLinkedQuestion(
    [
      { surah: 20, start: 118, end: 118 },
      { surah: 20, start: 119, end: 119 },
    ],
    'qul-1421h',
  )

  await openQuestionTools(user)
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

  await openQuestionTools(user)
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

  await openQuestionTools(user)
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

it('suggests 17:61–63 for قال when the first 200 matches are in earlier Surahs', async () => {
  const phrase = 'قال'
  const firstMatches = passages
    .filter(([, text]) => normalizePassageText(text).includes(phrase))
    .slice(0, 200)

  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const query = new URL(request.url).searchParams
      const page = Number(query.get('cursor') ?? 1)

      if (query.get('query') !== phrase || query.get('language') !== 'arabic')
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json(
        SearchPageResponseSchema.parse({
          status: 'ready',
          coverage: 'complete',
          nextCursor: page === 10 ? null : String(page + 1),
          items: firstMatches
            .slice((page - 1) * 20, page * 20)
            .map(buildSearchResult),
        }),
      )
    }),
  )

  await searchFromComparison(phrase)

  expect(firstMatches).toHaveLength(200)
  expect(firstMatches.every(([ref]) => Number(ref.split(':')[0]) < 17)).toBe(
    true,
  )
  expect(await screen.findByRole('button', { name: '17:61' })).toBeVisible()
  expect(screen.getByRole('button', { name: '17:62' })).toBeVisible()
  expect(screen.getByRole('button', { name: '17:63' })).toBeVisible()
})

async function searchFromComparison(phrase: string) {
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await openQuestionTools(user)
  await user.click(
    await screen.findByRole('button', { name: 'Compare passages' }),
  )
  const input = screen.getByRole('textbox', {
    name: 'Arabic phrase or passage reference',
  })
  await user.type(input, phrase)
  await user.click(
    screen.getByRole('button', { name: 'Find similar passages' }),
  )

  return { user, input }
}

it('suggests 17:110 for الرحمن', async () => {
  await searchFromComparison('الرحمن')

  expect(await screen.findByRole('button', { name: '17:110' })).toBeVisible()
})

it('suggests the repeated phrase فبأي آلاء ربكما تكذبان in Ar-Raḥmān', async () => {
  await searchFromComparison('فبأي آلاء ربكما تكذبان')

  const suggestions = await screen.findByRole('list', {
    name: 'Similar passages',
  })
  expect(
    within(suggestions)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['55:13', '55:16', '55:18', '55:21', '55:23'])
})

it('shows no matches for the alternate spelling الرحمان', async () => {
  await searchFromComparison('الرحمان')

  expect(
    await screen.findByText('No matching passages in this range.'),
  ).toBeVisible()
})

it('suggests 53:22 for ضيزا', async () => {
  await searchFromComparison('ضيزا')

  expect(await screen.findByRole('button', { name: '53:22' })).toBeVisible()
})

it('excludes both compared aayahs from the matches for فيها ولا', async () => {
  await searchFromComparison('فيها ولا')

  const suggestions = await screen.findByRole('list', {
    name: 'Similar passages',
  })
  expect(
    within(suggestions)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['20:74', '23:108', '52:23', '87:13'])
  expect(screen.getByText('Al-Isrāʾ through An-Nās')).toBeVisible()
})

it('shows five more matches for قال and focuses the sixth passage', async () => {
  const { user } = await searchFromComparison('قال')
  const suggestions = await screen.findByRole('list', {
    name: 'Similar passages',
  })
  const references = () =>
    within(suggestions)
      .getAllByRole('button')
      .map((button) => button.textContent)

  const first = ['17:49', '17:61', '17:62', '17:63', '17:90']
  expect(references()).toEqual(first)

  await user.click(screen.getByRole('button', { name: 'Show more passages' }))

  expect(
    within(suggestions).getByRole('button', { name: '17:94' }),
  ).toHaveFocus()
  expect(references()).toEqual([
    ...first,
    '17:94',
    '17:98',
    '17:101',
    '17:102',
    '18:4',
  ])
})

it('names the next search range and shows earlier matches only in whole Qur’an search', async () => {
  const phrase = 'قال'
  const { user, input } = await searchFromComparison(phrase)
  const widen = { name: 'Search the whole Qur’an' }
  const earlier = { name: '2:11' }

  expect(await screen.findByRole('button', { name: '17:61' })).toBeVisible()
  expect(screen.queryByRole('button', earlier)).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', widen))

  expect(screen.getByRole('button', earlier)).toBeVisible()
  expect(input).toHaveValue(phrase)
  expect(screen.getByRole('region', { name: '20:118' })).toBeVisible()

  const limit = screen.getByRole('button', {
    name: 'Limit search to Al-Isrāʾ through An-Nās',
  })

  expect(limit).not.toHaveAttribute('aria-pressed')

  await user.click(limit)

  expect(screen.getByRole('button', widen)).toBeVisible()
  expect(input).toHaveValue(phrase)
  expect(screen.getByRole('button', { name: '17:61' })).toBeVisible()
  expect(screen.queryByRole('button', earlier)).not.toBeInTheDocument()
})

it('compares a directly entered earlier reference without widening suggestions', async () => {
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await openQuestionTools(user)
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

  await openQuestionTools(user)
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

  await openQuestionTools(user)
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
  await openQuestionTools(user)
  const open = await screen.findByRole('button', { name: 'Compare passages' })

  await user.click(open)
  await user.click(screen.getByRole('button', { name: 'Close comparison' }))

  expect(open).toHaveFocus()
  expect(
    screen.queryByRole('region', { name: 'Compare passages' }),
  ).not.toBeInTheDocument()
})

it('keeps the comparison visible and explains the invalid reference', async () => {
  const { user } = renderLinkedQuestion([
    { surah: 20, start: 118, end: 118 },
    { surah: 20, start: 119, end: 119 },
  ])

  await openQuestionTools(user)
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

it('keeps aayahs in source order when a passage crosses a page boundary', async () => {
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

  await openQuestionTools(user)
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

it('shows a passage error when a word is missing from the middle of an aayah', async () => {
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

  await openQuestionTools(user)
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
