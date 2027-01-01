import { screen, within } from '@testing-library/react'
import './study-passage-index'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished } from 'vitest'
import previous from '../public/qul-1405h/p309.json'
import fatiha from '../public/qul-1405h/p1.json'
import maryam from '../public/qul-1405h/p310.json'
import alternateCue from '../public/qul/p309.json'
import alternateOpening from '../public/qul/p310.json'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
  fontIntegrity,
  buildFontResponse,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import { questionSchema } from '../src/features/study/study-question-client'
import {
  accountId,
  questions,
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'
import { readStudyReviews } from './study-review-schedule'
import { buildQuestion, openRecall } from './test-utils/study-recall-testing'
import {
  buildExplanationExample,
  buildReadingExample,
} from './test-utils/saved-comparison'
import { servePage } from './test-utils/comparison-reader'
import { buildSequenceExample } from './test-utils/saved-sequence'
import entry from './test-utils/sequence.json'

const library = '/quran-questions-recall/?view=library'

async function previewSequence(steps = entry.data.steps, destination = maryam) {
  server.use(
    http.get(questions, () => HttpResponse.json([])),
    http.post(questions, async ({ request }) => {
      const saved = questionSchema.parse(await request.json())

      server.use(
        http.get(questions, () => HttpResponse.json([saved])),
        http.patch(questions, async ({ request }) => {
          const changes = await request.json()

          if (new URL(request.url).searchParams.get('id') !== `eq.${saved.id}`)
            return new HttpResponse(null, { status: 400 })

          if (!changes || typeof changes !== 'object')
            return new HttpResponse(null, { status: 400 })

          return HttpResponse.json([{ ...saved, ...changes }])
        }),
      )

      return new HttpResponse(null, { status: 201 })
    }),
    http.get(getQulAssetUrl('p309.json'), () => HttpResponse.json(previous)),
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.json(destination)),
  )

  const page = renderQuranQuestionsRecallPage(library)
  const { user } = page

  await user.click(
    await screen.findByRole('button', { name: 'Paste a ChatGPT answer' }),
  )
  await user.click(screen.getByRole('textbox', { name: 'Capture JSON' }))
  await user.paste(JSON.stringify({ ...entry, data: { steps } }))
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

  return page
}

async function saveSequence() {
  const page = await previewSequence()

  await page.user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )
  await screen.findByRole('link', { name: entry.question })
  page.unmount()
}

it('reopens a sequence across pages and reveals one three-word opening per step', async () => {
  await saveSequence()
  const { user } = renderQuranQuestionsRecallPage(library)

  await user.click(await screen.findByRole('link', { name: entry.question }))

  const panel = within(await screen.findByRole('region', { name: 'Sequence' }))
  const first = 'رَّبُّ ٱلسَّمَٰوَٰتِ وَٱلۡأَرۡضِ'
  const second = 'وَيَقُولُ ٱلۡإِنسَٰنُ أَءِذَا'

  expect(await panel.findByText('رَبُّكَ نَسِيّٗا')).toBeVisible()
  expect(screen.queryByText(entry.answer)).toBeNull()
  expect(panel.queryByText(first)).toBeNull()

  await user.click(panel.getByRole('button', { name: 'Reveal opening' }))

  expect(panel.getByText(first)).toBeVisible()
  expect(panel.queryByText(second)).toBeNull()

  await user.click(panel.getByRole('button', { name: 'Next step' }))

  expect(panel.getByText('تَعۡلَمُ لَهُۥ سَمِيّٗا')).toBeVisible()
  expect(panel.queryByText(second)).toBeNull()

  await user.click(panel.getByRole('button', { name: 'Reveal opening' }))

  expect(panel.getByText(second)).toHaveAttribute('dir', 'rtl')
  expect(screen.getByText(entry.answer)).toBeVisible()
})

it('keeps the next opening covered when a comparison reaches its page from 7:161', async () => {
  servePage()
  const comparison = buildQuestion(buildReadingExample())
  const link = {
    ...entry,
    question: 'What follows the ending of 2:58?',
    data: {
      steps: [
        {
          from: '2:58',
          to: '2:59',
          ending: 'المحسنين',
          opening: 'فبدل الذين ظلموا',
        },
      ],
    },
  }

  const sequence = buildQuestion(buildSequenceExample(link))

  server.use(
    http.get(questions, () => HttpResponse.json([comparison, sequence])),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=171',
  )

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 7:161' }))
  const panel = within(await screen.findByRole('dialog'))
  await panel.findByRole('region', { name: 'Page 171' })

  await user.click(panel.getByRole('button', { name: '2:58' }))
  const page = await panel.findByRole('region', { name: 'Page 9' })

  expect(page).not.toHaveTextContent('فَبَدَّلَ')

  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))

  expect(page).toHaveTextContent('حِطَّةٞ')
  expect(within(page).getAllByText('Missing word')).toHaveLength(3)
  expect(page).not.toHaveTextContent('فَبَدَّلَ')
})

it('keeps a skipped aayah editable and prevents saving the non-adjacent pair', async () => {
  const steps = entry.data.steps
    .slice(1)
    .map((step) => ({ ...step, from: '19:64', ending: 'نسيا' }))

  await previewSequence(steps)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'data.steps.0.to · Choose the immediately following aayah.',
  )
  expect(screen.getByRole('textbox', { name: 'Capture JSON' })).toHaveValue(
    JSON.stringify({ ...entry, data: { steps } }),
  )
  expect(
    screen.queryByRole('button', { name: 'Save imported answer' }),
  ).toBeNull()
})

it('rejects a second link that restarts at the previous source', async () => {
  await previewSequence(entry.data.steps.slice(0, 1).concat(entry.data.steps))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'data.steps.1.from · Start at the previous destination.',
  )
})

it('requests a first step for an empty sequence', async () => {
  await previewSequence([])

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'data.steps · Add at least one step.',
  )
})

it('rejects a cue that stops before the final word', async () => {
  await previewSequence(
    entry.data.steps.map((step) => ({ ...step, ending: 'ربك' })),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'data.steps.0.ending · Use the final words of 19:64.',
  )
})

it('rejects a two-word opening when the destination has more words', async () => {
  await previewSequence(
    entry.data.steps
      .slice(1)
      .map((step) => ({ ...step, opening: 'ويقول الإنسن' })),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'data.steps.0.opening · Use the first 3 words of 19:66.',
  )
})

it('withholds the saved opening until a missing destination page can be checked again', async () => {
  await saveSequence()
  server.use(
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.error(), {
      once: true,
    }),
  )

  const { user } = renderQuranQuestionsRecallPage(library)

  await user.click(await screen.findByRole('link', { name: entry.question }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not check the sequence.',
  )
  expect(screen.queryByRole('button', { name: 'Reveal opening' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Retry verification' }))

  expect(
    await screen.findByRole('button', { name: 'Reveal opening' }),
  ).toBeVisible()
})

it('withholds recall when the printed page has a different opening from the saved sequence', async () => {
  mockPageFontAndGetRegistry()
  await saveSequence()
  const disputed = {
    ...maryam,
    fontIntegrity,
    lines: maryam.lines.map((line) => ({
      ...line,
      tokens: line.tokens.map((word) =>
        word.ref === '19:65:1' ? { ...word, text: 'خطأ' } : word,
      ),
    })),
  }

  server.use(
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.json(disputed), {
      once: true,
    }),
    http.get(getQulAssetUrl('p310.woff2'), buildFontResponse),
  )

  renderQuranQuestionsRecallPage('/quran-questions-recall/?page=310')

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not verify the protected words.',
  )
  expect(screen.queryByRole('region', { name: 'Page 310' })).toBeNull()
})

async function openSavedSequencePage() {
  mockPageFontAndGetRegistry()
  await saveSequence()
  server.use(
    http.get(getQulAssetUrl('p310.json'), () =>
      HttpResponse.json({ ...maryam, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p310.woff2'), buildFontResponse),
  )

  return renderQuranQuestionsRecallPage('/quran-questions-recall/?page=310')
}

it('keeps the three words of a protected opening covered in the Page notes excerpt', async () => {
  const { user } = await openSavedSequencePage()
  await screen.findByRole('region', { name: 'Page 310' })

  await openStudyTool(user, 'Page notes')

  const notes = await screen.findByRole('region', { name: 'Page notes' })

  expect(
    within(notes).getByRole('link', { name: entry.question }),
  ).toBeVisible()
  expect(notes).toHaveTextContent('وَمَا بَيۡنَهُمَا')
  expect(notes).not.toHaveTextContent(/رَّبُّ|ٱلسَّمَٰوَٰتِ|وَٱلۡأَرۡضِ/u)
  expect(within(notes).getAllByText('Missing word')).toHaveLength(3)
})

it('restores focus to a protected page note after marking the question as a favourite', async () => {
  const { user } = await openSavedSequencePage()
  await screen.findByRole('region', { name: 'Page 310' })
  await openStudyTool(user, 'Page notes')
  await user.click(await screen.findByRole('link', { name: entry.question }))

  await user.click(
    screen.getByRole('button', { name: 'Favourite', pressed: false }),
  )
  await screen.findByRole('button', { name: 'Favourite', pressed: true })
  await user.click(screen.getByRole('button', { name: 'Close question' }))

  expect(
    await screen.findByRole('link', { name: entry.question }),
  ).toHaveFocus()
})

it('covers both openings on direct load, uncovers one at a time, retries and returns focus after one rating', async () => {
  onTestFinished(() => localStorage.clear())
  const { user } = await openSavedSequencePage()

  const printed = await screen.findByRole('region', { name: 'Page 310' })

  expect(within(printed).getAllByText('Missing word')).toHaveLength(6)
  expect(printed).toHaveTextContent('سَمِيّٗا')

  await openStudyTool(user, 'Compare and recall')
  const trigger = screen.getByRole('button', { name: 'Recall 19:65' })
  await user.click(trigger)
  const dialog = within(await screen.findByRole('dialog'))
  const mushaf = await dialog.findByRole('region', { name: 'Page 310' })

  expect(dialog.getByText('رَبُّكَ نَسِيّٗا')).toBeVisible()
  expect(mushaf).not.toHaveTextContent('وَيَقُولُ')

  await user.click(dialog.getByRole('button', { name: 'Reveal opening' }))

  expect(dialog.getByText('رَّبُّ ٱلسَّمَٰوَٰتِ وَٱلۡأَرۡضِ')).toBeVisible()
  expect(within(mushaf).getAllByText('Missing word')).toHaveLength(3)
  expect(mushaf).not.toHaveTextContent('وَيَقُولُ')

  await user.click(dialog.getByRole('button', { name: 'Try again' }))

  expect(within(mushaf).getAllByText('Missing word')).toHaveLength(6)

  await user.click(dialog.getByRole('button', { name: 'Reveal opening' }))
  await user.click(dialog.getByRole('button', { name: 'Next step' }))

  expect(dialog.getByText('تَعۡلَمُ لَهُۥ سَمِيّٗا')).toBeVisible()
  expect(dialog.getByRole('heading', { name: 'Recall 19:66' })).toBeVisible()
  expect(mushaf).not.toHaveTextContent('وَيَقُولُ')

  await user.click(dialog.getByRole('button', { name: 'Reveal opening' }))

  expect(mushaf).toHaveTextContent('وَيَقُولُ')

  await user.click(dialog.getByRole('button', { name: 'Recalled' }))

  expect(trigger).toHaveFocus()
  expect(readStudyReviews(accountId)).toMatchObject([{ rating: 'recalled' }])
})

it('offers a library rating after revisiting the first cue and revealing the final opening', async () => {
  await saveSequence()
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))
  await user.click(
    await screen.findByRole('button', { name: 'Reveal opening' }),
  )

  expect(screen.queryByRole('button', { name: 'Recalled' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Next step' }))

  expect(screen.getByRole('button', { name: 'Reveal opening' })).toHaveFocus()

  await user.click(screen.getByRole('button', { name: 'Previous step' }))

  expect(screen.getByText('رَبُّكَ نَسِيّٗا')).toBeVisible()
  expect(screen.queryByText('رَّبُّ ٱلسَّمَٰوَٰتِ وَٱلۡأَرۡضِ')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Reveal opening' }))
  await user.click(screen.getByRole('button', { name: 'Next step' }))
  await user.click(screen.getByRole('button', { name: 'Reveal opening' }))

  expect(screen.getByText('وَيَقُولُ ٱلۡإِنسَٰنُ أَءِذَا')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Recalled' })).toBeVisible()
})

it('keeps the cue page closed until the selected edition supplies the opening across the break', async () => {
  mockPageFontAndGetRegistry()
  await saveSequence()
  const destination = getQulAssetUrl('p310.json', 'qul')
  server.use(
    http.get(getQulAssetUrl('p309.json', 'qul'), () =>
      HttpResponse.json({ ...alternateCue, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p309.woff2', 'qul'), buildFontResponse),
    http.get(destination, () => HttpResponse.error(), { once: true }),
    http.get(destination, () => HttpResponse.json(alternateOpening)),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=309',
    'qul-1421h',
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not verify the protected words.',
  )
  expect(screen.queryByRole('button', { name: 'Recall 19:64' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Retry verification' }))
  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 19:64' }))
  const panel = within(await screen.findByRole('dialog'))

  expect(panel.getByText('رَبُّكَ نَسِيّٗا')).toBeVisible()

  await user.click(panel.getByRole('button', { name: 'Reveal opening' }))

  expect(panel.getByText('19:65 · Page 310')).toBeVisible()
  expect(panel.getByText('رَّبُّ ٱلسَّمَٰوَٰتِ وَٱلۡأَرۡضِ')).toBeVisible()
})

it('shows a verification error for a truncated destination', async () => {
  const incomplete = {
    ...maryam,
    lines: maryam.lines.map((line) => ({
      ...line,
      tokens: line.tokens.filter(
        (token) => !/^19:66:[3-8]$/u.test(token.ref ?? ''),
      ),
    })),
  }

  const steps = entry.data.steps
    .slice(1)
    .map((step) => ({ ...step, opening: 'ويقول الإنسن' }))

  await previewSequence(steps, incomplete)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t check the passage. Select Preview answer to retry.',
  )
})

it('reveals exactly two words for the third aayah of Al-Fatihah', async () => {
  server.use(
    http.get(getQulAssetUrl('p1.json'), () => HttpResponse.json(fatiha)),
  )

  const steps = [
    { from: '1:2', to: '1:3', ending: 'العلمين', opening: 'الرحمن الرحيم' },
  ]

  const { user } = await previewSequence(steps)

  await user.click(
    await screen.findByRole('button', { name: 'Reveal opening' }),
  )

  expect(screen.getByText('ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ')).toBeVisible()
})

it('shows each reference once and links the revealed opening to its masked words in the selected edition', async () => {
  mockPageFontAndGetRegistry()
  await saveSequence()
  server.use(
    http.get(getQulAssetUrl('p309.json', 'qul'), () =>
      HttpResponse.json(alternateCue),
    ),
    http.get(getQulAssetUrl('p310.json', 'qul'), () =>
      HttpResponse.json({ ...alternateOpening, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p310.woff2', 'qul'), buildFontResponse),
  )

  const { user } = renderQuranQuestionsRecallPage(library, 'qul-1421h')

  await user.click(await screen.findByRole('link', { name: entry.question }))
  const sequence = await screen.findByRole('region', { name: 'Sequence' })
  const panel = within(sequence)
  const cue = await panel.findByRole('button', {
    name: 'Open passage 19:64 · Page 309 · Word 17',
  })

  expect(cue).toHaveTextContent(/^19:64$/)
  expect(panel.queryByRole('button', { name: /Open passage 19:65/ })).toBeNull()

  await user.click(panel.getByRole('button', { name: 'Reveal opening' }))
  const opening = panel.getByRole('button', {
    name: 'Open passage 19:65 · Page 310 · Word 1',
  })

  expect(opening).toHaveTextContent(/^19:65$/)
  expect(sequence.textContent?.match(/19:6[45]/gu)).toEqual(['19:64', '19:65'])
  expect(
    screen.queryByRole('button', { name: /Open passage 19:66/ }),
  ).toBeNull()

  await user.click(opening)

  expect(
    await screen.findByRole('button', { name: 'Recall 19:65' }),
  ).toHaveFocus()
  expect(
    within(
      await screen.findByRole('region', { name: 'Page 310' }),
    ).getAllByText('Missing word'),
  ).toHaveLength(6)
})

it('withholds an ending that would give away another unanswered question on the page', async () => {
  mockPageFontAndGetRegistry()
  const example = buildExplanationExample()
  const saved = example.capture_details.explanation
  const shared = 'سَمِيّٗا'
  const explanation = buildQuestion({
    ...example,
    passages: [
      {
        surah: 19,
        start: 65,
        end: 65,
        location: { edition: 'qul-1405h', page: 310, occurrence: 12 },
      },
    ],
    capture_details: {
      ...example.capture_details,
      explanation: {
        ...saved,
        entry: {
          ...saved.entry,
          data: { ...saved.entry.data, ref: '19:65', phrase: shared },
        },
        spans: [
          { text: shared, start: '19:65:12', end: '19:65:12', page: 310 },
        ],
      },
    },
  })

  const link = { ...entry, data: { steps: entry.data.steps.slice(1) } }
  const sequence = buildQuestion(buildSequenceExample(link))

  server.use(
    http.get(questions, () => HttpResponse.json([sequence, explanation])),
    http.get(getQulAssetUrl('p310.json'), () =>
      HttpResponse.json({ ...maryam, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p310.woff2'), buildFontResponse),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=310',
  )

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 19:65' }))

  const dialog = await screen.findByRole('dialog')

  expect(dialog).not.toHaveTextContent(shared)
  expect(dialog).toHaveTextContent('This ending would reveal another question.')
})
