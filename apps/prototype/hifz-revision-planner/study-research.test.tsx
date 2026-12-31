import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import page291 from '../public/qul-1405h/p291.json'
import {
  getQulAssetUrl,
  fontIntegrity,
  buildFontResponse,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import {
  account,
  bookResponse,
  createDraftStore,
  endpoint,
  openBook,
  serveStudy,
  setupPreviewFonts,
  setToday,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'
import { entry } from './enrolment'
import comparison from './design-history/reading-study-drafts/Al-Isra-90-91.json'

const today = '2026-12-24'

async function openResearch(
  records = createDraftStore(),
  secondWord = '17:95:5',
) {
  setToday(today)
  const page = buildBookPage({
    page: 291,
    edition: 'qul-1405h',
    first_aayah: [17, 87],
    last_aayah: [17, 96],
    completions: [
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 3,
        marks: [
          { ref: '17:90:6', kind: 'Mistake' },
          { ref: '17:92:8', kind: 'Peek' },
          { ref: '17:95:5', kind: 'Mistake' },
        ],
      },
    ],
  })

  server.use(
    http.get(
      'https://book.example.test/functions/v1/quran-reader/v3/chapters',
      () =>
        HttpResponse.json({
          items: [
            {
              id: 17,
              name: 'Al-Isra',
              arabic: 'الإسراء',
              meaning: 'The Night Journey',
              verses: 111,
              place: 'Meccan',
            },
          ],
        }),
    ),
    http.get(endpoint, () => bookResponse([page])),
    http.get(getQulAssetUrl('p291.json'), () =>
      HttpResponse.json({ ...page291, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p291.woff2'), buildFontResponse),
  )

  const book = openBook(undefined, undefined, records)
  const { user } = book
  await user.click(await screen.findByText('Study drafts'))
  await user.click(screen.getByRole('button', { name: /Page 291 .* drafts/ }))
  await user.click(screen.getByRole('checkbox', { name: /17:90:6/ }))
  await user.click(
    screen.getByRole('checkbox', { name: new RegExp(secondWord) }),
  )
  await user.click(await screen.findByRole('button', { name: 'Qaf research' }))

  return { ...book, page }
}

it('copies only the selected canonical words and references with the reading tradition in one Qaf request', async () => {
  const { user } = await openResearch()

  await user.click(screen.getByRole('button', { name: 'Copy Qaf request' }))

  const request = await navigator.clipboard.readText()
  expect(request).toContain('17:90:6 تَفۡجُرَ')
  expect(request).toContain('17:95:5 ٱلۡأَرۡضِ')
  expect(request).toContain('حفص')
  expect(request).not.toMatch(/17:92|أَوۡ|Mistake|Peek|291|2026/u)
  expect(request).not.toContain(account)
  expect(await screen.findByRole('status')).toHaveTextContent('Request copied')
})

async function importAnswers(
  user: Awaited<ReturnType<typeof openResearch>>['user'],
  answers: unknown,
) {
  await user.click(screen.getByRole('button', { name: 'Import Qaf answers' }))
  await user.click(screen.getByRole('textbox', { name: 'Qaf answers (JSON)' }))
  await user.paste(JSON.stringify(answers))
  await user.click(screen.getByRole('button', { name: 'Check answers' }))
}

it('separates a valid comparison from malformed, unmatched and unselected replies and reveals its unchecked source separately from the memory aid', async () => {
  const records = createDraftStore()
  const { user } = await openResearch(records)
  const unselected = {
    ...comparison,
    type: 'explanation',
    data: { ref: '17:92', phrase: 'كِسَفًا', basis: 'commentary' },
  }
  const mismatch = {
    ...unselected,
    data: { ...unselected.data, ref: '17:95', phrase: 'تَفۡجُرَ' },
  }

  await importAnswers(user, [
    comparison,
    { ...comparison, version: 1 },
    mismatch,
    unselected,
  ])

  expect(await screen.findByText('17:90:6 · Comparison')).toBeVisible()
  expect(screen.getByText(/Answer 2 · Check the v2/)).toBeVisible()
  expect(screen.getByText(/Answer 3 · Check the wording/)).toBeVisible()
  expect(screen.getByText(/Answer 4 · Select/)).toBeVisible()
  expect(screen.queryByText(comparison.answer)).toBeNull()
  expect(screen.queryByText(/لِأَنَّ الْيَنْبُوعَ وَاحِدٌ/)).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByText(comparison.answer)).toBeVisible()
  expect(screen.getByText(/لِأَنَّ الْيَنْبُوعَ وَاحِدٌ/)).toBeVisible()
  expect(screen.getByText('البغوي، معالم التنزيل')).toBeVisible()
  expect(screen.getByText(/ج ٣، ص ١٦١/)).toBeVisible()
  expect(
    screen.getByRole('link', { name: 'Open source 1 on Qaf' }),
  ).toHaveAttribute(
    'href',
    'https://qaf.ai/ar/passages/5f2d5290-4d1f-529c-b368-4d6d015e6267',
  )
  expect(screen.getByText(/Unchecked/)).toBeVisible()
  expect(screen.getByText('Memory aid')).toBeVisible()
  expect(screen.getByText(/ينبوع واحد، جيم مخفّفة/)).toBeVisible()
  expect(records.size).toBe(0)
})

it('withholds answers without a quoted source, a Qaf passage link or the exact printed vowels', async () => {
  const { user } = await openResearch()
  const noQuote = {
    ...comparison,
    details: [{ ...comparison.details[0], text: 'Unattributed assertion' }],
  }
  const badLink = {
    ...comparison,
    sources: [{ label: 'Book', locator: 'p. 1 · https://example.org' }],
  }
  const changed = {
    ...comparison,
    data: {
      ...comparison.data,
      differences: [{ ...comparison.data.differences[0], left: 'تُفۡجُرَ' }],
    },
  }

  await importAnswers(user, [noQuote, badLink, changed])

  expect(
    await screen.findByText(/Answer 1 · Include a quotation/),
  ).toBeVisible()
  expect(screen.getByText(/Answer 2 · Include a quotation/)).toBeVisible()
  expect(screen.getByText(/Answer 3 · Check the wording/)).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Reveal answer' })).toBeNull()
})

it('offers an explanation for the selected eighth word when the same word also begins the aayah', async () => {
  const { user } = await openResearch(createDraftStore(), '17:92:8')
  const repeated = {
    ...comparison,
    type: 'explanation',
    data: { ref: '17:92', phrase: 'أَوۡ', basis: 'commentary' },
  }

  await importAnswers(user, repeated)

  expect(await screen.findByText('17:92:8 · Explanation')).toBeVisible()
  expect(screen.queryByText('17:92:1 · Explanation')).toBeNull()
})

it('keeps a comparison private across reload and saves its exact matches and unchecked evidence only on Study acceptance', async () => {
  const records = createDraftStore()
  const { user, unmount } = await openResearch(records)
  await importAnswers(user, comparison)
  await user.click(await screen.findByRole('button', { name: 'Reveal answer' }))

  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))

  expect(await screen.findByText('Kept as draft')).toBeVisible()
  expect([...records.values()]).toMatchObject([
    {
      ref: '17:90:6',
      question_id: null,
      edits: { question: comparison.question },
    },
  ])
  unmount()

  const next = await openResearch(records)
  const { saved } = serveStudy(records)
  await next.user.click(screen.getByRole('button', { name: 'Back to drafts' }))
  expect(screen.getByText('Qaf comparison')).toBeVisible()
  await next.user.click(screen.getByRole('checkbox', { name: /17:95:5/ }))
  await next.user.click(screen.getByRole('button', { name: 'Save to Study' }))

  expect(
    await screen.findByRole('link', { name: /Open in Study.*17:90:6/ }),
  ).toBeVisible()
  expect([...saved.values()]).toMatchObject([
    {
      word: '17:90:6',
      question: comparison.question,
      answer: comparison.answer,
      passages: [
        { surah: 17, start: 90, location: { occurrence: 6 } },
        { surah: 17, start: 91, location: { occurrence: 8 } },
      ],
      capture_details: {
        comparison: {
          entry: comparison,
          matches: [
            { left: { start: '17:90:6' }, right: { start: '17:91:8' } },
          ],
        },
      },
    },
  ])
  expect(
    [...saved.values()][0]?.answer_support?.checked_comparison_sources,
  ).toBeUndefined()
})

it('reports a concurrent edit instead of claiming the late comparison was kept and restores the newer prompt', async () => {
  const records = createDraftStore()
  const { user, page } = await openResearch(records)
  await importAnswers(user, comparison)
  await user.click(await screen.findByRole('button', { name: 'Reveal answer' }))
  const draft = {
    ...entry.parse(page),
    ref: '17:90:6',
    user_id: account,
    scheduled_date: today,
  } as const
  const edits = {
    question: 'Keep this question',
    answer: 'New answer',
    personal_note: 'Private note',
  }
  records.set(JSON.stringify(draft), {
    ...draft,
    id: crypto.randomUUID(),
    question_id: null,
    edits,
  })

  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))

  expect(
    await screen.findByText('Your existing draft is unchanged.'),
  ).toBeVisible()
  expect(screen.queryByText('Kept as draft')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Back to drafts' }))
  expect(screen.getByText(edits.question)).toBeVisible()
  expect([...records.values()]).toMatchObject([{ edits }])
})

it('conceals other marked words in questions, answers and source details and closes the first reveal when switching answers', async () => {
  const { user } = await openResearch()
  const first = {
    ...comparison,
    question: 'تَفۡجُرَ ٱلۡأَرۡضِ',
    answer: 'تَفۡجُرَ أَوۡ',
    details: [
      ...comparison.details,
      { title: 'Cue', text: 'ٱلۡأَرۡضِ', sourceNumbers: [] },
    ],
  }
  const second = {
    ...comparison,
    type: 'explanation',
    question: 'أَوۡ',
    answer: 'ٱلۡأَرۡضِ',
    data: { ref: '17:95', phrase: 'ٱلۡأَرۡضِ', basis: 'commentary' },
  }

  await importAnswers(user, [first, second])

  const [left, right] = await screen.findAllByRole('button', {
    name: 'Reveal answer',
  })
  if (!left || !right) throw new Error('Expected both answers')
  const dialog = screen.getByRole('dialog', { name: 'Qaf research' })
  expect(dialog).not.toHaveTextContent(/تَفۡجُرَ|ٱلۡأَرۡضِ|أَوۡ/)

  await user.click(left)

  expect(dialog).toHaveTextContent('تَفۡجُرَ')
  expect(dialog).not.toHaveTextContent(/ٱلۡأَرۡضِ|أَوۡ/)

  await user.click(right)

  expect(dialog).toHaveTextContent('ٱلۡأَرۡضِ')
  expect(dialog).not.toHaveTextContent(/تَفۡجُرَ|أَوۡ/)
})

it('keeps the source after a private note edit and shows it only on reveal in draft preview', async () => {
  setupPreviewFonts()
  const { user } = await openResearch()
  await importAnswers(user, comparison)
  await user.click(await screen.findByRole('button', { name: 'Reveal answer' }))
  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))
  await screen.findByText('Kept as draft')
  await user.click(screen.getByRole('button', { name: 'Back to drafts' }))
  await user.click(screen.getByRole('button', { name: 'Edit 17:90:6' }))
  await user.type(
    await screen.findByRole('textbox', { name: 'Personal note' }),
    'Private cue',
  )
  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))

  await user.click(
    await screen.findByRole('button', { name: 'Preview 17:90:6' }),
  )

  const reveal = await screen.findByRole('button', { name: 'Reveal answer' })
  expect(screen.queryByText('البغوي، معالم التنزيل')).toBeNull()

  await user.click(reveal)

  expect(screen.getByText('Private cue')).toBeVisible()
  expect(screen.getByText('البغوي، معالم التنزيل')).toBeVisible()
  expect(screen.getByText(/لِأَنَّ الْيَنْبُوعَ وَاحِدٌ/)).toBeVisible()
})

it('keeps broken JSON editable and focuses the review summary after a retry', async () => {
  const { user } = await openResearch()
  await user.click(screen.getByRole('button', { name: 'Import Qaf answers' }))
  const input = screen.getByRole('textbox', { name: 'Qaf answers (JSON)' })
  await user.paste('{')
  await user.click(screen.getByRole('button', { name: 'Check answers' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Paste one JSON answer',
  )
  expect(input).toHaveValue('{')

  await user.clear(input)
  await user.paste(JSON.stringify(comparison))
  await user.click(screen.getByRole('button', { name: 'Check answers' }))

  expect(await screen.findByRole('status')).toHaveFocus()
})

it('keeps the comparison question readable while concealing both printed verbs until reveal', async () => {
  const { user } = await openResearch()

  await importAnswers(user, comparison)

  expect(await screen.findByText(comparison.question)).toBeVisible()
  const review = within(screen.getByRole('dialog', { name: 'Qaf research' }))
  expect(review.queryByText('تَفۡجُرَ')).toBeNull()
  expect(review.queryByText('فَتُفَجِّرَ')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(review.getByText('تَفۡجُرَ')).toBeVisible()
  expect(review.getByText('فَتُفَجِّرَ')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))
  await screen.findByText('Kept as draft')
  await user.click(screen.getByRole('button', { name: 'Back to drafts' }))
  expect(screen.getByText(comparison.question)).toBeVisible()
})
