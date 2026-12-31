import { render, screen, within } from '@testing-library/react'
// Build the full passage index before the first Find similar query starts its timeout.
import '../study-passage-index'
import userEvent from '@testing-library/user-event'
import { useReadingControls } from '../../src/features/mushaf/reading-controls'
import { StudyPage } from './study-page'
import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../src/test-server'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../../src/features/mushaf/mushaf.test-data'
import baqarah from '../../public/qul-1405h/p9.json'
import nisa from '../../public/qul-1405h/p102.json'
import maidah from '../../public/qul-1405h/p111.json'
import isra from '../../public/qul-1405h/p288.json'
import yusuf from '../../public/qul-1405h/p238.json'
import { serveComparison, servePage } from '../test-utils/comparison-reader'
import { buildQuestion } from '../test-utils/study-recall-testing'
import { comparison } from '../test-utils/saved-comparison'
import {
  openStudyTool,
  questions,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'

async function selectWord(name = 'ٱلۡبَابَ') {
  const question = serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  const word = await screen.findByRole('button', { name })
  await user.click(word)

  return { user, word, question }
}

function EmbeddedReader() {
  const reading = useReadingControls('Quran Questions & Recall')

  return (
    <StudyPage
      reading={reading}
      number={9}
      assetBaseUrl="/embedded/"
      onPageChange={() => {}}
    />
  )
}

it('previews the match from the embedded reader’s edition assets', async () => {
  mockPageFontAndGetRegistry()
  server.use(
    http.get('/embedded/p9.json', () =>
      HttpResponse.json({ ...baqarah, fontIntegrity }),
    ),
    http.get('/embedded/p9.woff2', buildFontResponse),
    http.get('/embedded/p102.json', () => HttpResponse.json(nisa)),
  )

  const user = userEvent.setup()
  render(<EmbeddedReader />)

  await user.click(await screen.findByRole('button', { name: 'ٱلۡبَابَ' }))
  await user.click(screen.getByRole('button', { name: 'Find similar' }))

  expect(await screen.findByText('4:154')).toBeVisible()
})

it('replaces navigation with word actions and returns focus to the word on close', async () => {
  const { user, word } = await selectWord()

  const actions = within(screen.getByRole('group', { name: 'Word actions' }))

  expect(word).toHaveAttribute('aria-pressed', 'true')
  expect(actions.getByRole('button', { name: 'Find similar' })).toHaveFocus()
  expect(actions.getByRole('button', { name: 'Ask' })).toBeVisible()
  expect(actions.getByRole('button', { name: 'More actions' })).toBeVisible()
  expect(screen.queryByRole('textbox', { name: 'Question' })).toBeNull()
  expect(
    screen.queryByRole('navigation', { name: 'Page navigation' }),
  ).toBeNull()

  await user.click(actions.getByRole('button', { name: 'Close selection' }))

  expect(word).toHaveFocus()
  expect(word).toHaveAttribute('aria-pressed', 'false')
  expect(
    screen.getByRole('navigation', { name: 'Page navigation' }),
  ).toBeVisible()
})

async function openAllMatches() {
  server.use(
    http.get(getQulAssetUrl('p102.json'), () => HttpResponse.json(nisa)),
  )

  const { user, word } = await selectWord()
  await user.click(screen.getByRole('button', { name: 'Find similar' }))
  await user.click(await screen.findByRole('button', { name: 'All matches' }))

  return {
    user,
    word,
    input: screen.getByRole('searchbox', { name: 'Arabic phrase' }),
  }
}

it('shows both occurrences in 12:25 for the selected word in All matches', async () => {
  const { word, input } = await openAllMatches()

  expect(input).toHaveValue(word.textContent)
  expect(screen.getByText('Whole Qur’an')).toBeVisible()
  const results = within(screen.getByRole('list', { name: 'All matches' }))

  const first = results.getByRole('button', { name: '12:25 · Word 2' })
  const second = results.getByRole('button', { name: '12:25 · Word 10' })

  expect(within(first).getByRole('mark')).toHaveTextContent('ٱلۡبَابَ')
  expect(within(second).getByRole('mark')).toHaveTextContent('ٱلۡبَابِۚ')
})

it('restores the expanded Al-Isrāʾ through An-Nās results for قال after searching the whole Qur’an', async () => {
  const { user, input } = await openAllMatches()
  const phrase = 'قال'
  const focused = 'Limit search to Al-Isrāʾ through An-Nās'
  const all = 'Search the whole Qur’an'

  expect(screen.queryByRole('button', { name: focused })).toBeNull()

  await user.clear(input)
  await user.type(input, `${phrase}{Enter}`)
  await user.click(screen.getByRole('button', { name: 'Filters' }))
  await user.click(screen.getByRole('button', { name: focused }))

  expect(await screen.findByText('17:61')).toBeVisible()
  expect(screen.getByText('17:62')).toBeVisible()
  expect(screen.getByText('17:63')).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent(/Showing 5 of/)
  expect(screen.queryByText('18:21')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Show more passages' }))

  expect(screen.getByRole('button', { name: '18:21' })).toHaveFocus()
  expect(input).toHaveValue(phrase)

  await user.click(screen.getByRole('button', { name: all }))

  expect(screen.getByText('2:30 · Word 2')).toBeVisible()
  expect(screen.queryByText('17:61')).toBeNull()
  expect(input).toHaveValue(phrase)

  await user.click(screen.getByRole('button', { name: focused }))

  expect(screen.getByRole('button', { name: all })).toBeVisible()
  expect(screen.getByText('18:21')).toBeVisible()
  expect(screen.getByText('17:61')).toBeVisible()
  expect(screen.queryByText('2:30 · Word 2')).toBeNull()
  expect(input).toHaveValue(phrase)
})

it('replaces the old results with the full marked phrase after editing the search', async () => {
  const { user, input } = await openAllMatches()

  await user.clear(input)
  await user.type(input, 'قال اذهب')

  expect(screen.queryByRole('list', { name: 'All matches' })).toBeNull()
  expect(screen.queryByText('No other matches in this range.')).toBeNull()

  await user.keyboard('{Enter}')

  const result = await screen.findByRole('button', { name: '17:63' })

  expect(within(result).getByRole('mark')).toHaveTextContent('قَالَ ٱذۡهَبۡ')
})

it('asks for Arabic instead of reporting no matches for a blank phrase', async () => {
  const { user, input } = await openAllMatches()

  await user.clear(input)
  await user.type(input, '   {Enter}')

  expect(input).toHaveAccessibleDescription('Enter an Arabic phrase.')
  expect(screen.queryByText('No other matches in this range.')).toBeNull()
})

it('clears the empty filtered search and focuses the phrase field on Reset', async () => {
  const { user, input } = await openAllMatches()

  await user.click(screen.getByRole('button', { name: 'Filters' }))
  await user.click(
    screen.getByRole('button', {
      name: 'Limit search to Al-Isrāʾ through An-Nās',
    }),
  )
  await user.click(screen.getByRole('button', { name: 'Filters' }))

  expect(screen.getByRole('status')).toHaveTextContent(
    'No other matches in this range.',
  )

  await user.click(screen.getByRole('button', { name: 'Reset' }))

  expect(input).toHaveFocus()
  expect(input).toHaveValue('')
  expect(screen.getByText('Whole Qur’an')).toBeVisible()
  expect(screen.queryByText('No other matches in this range.')).toBeNull()
  expect(screen.queryByRole('list', { name: 'All matches' })).toBeNull()
})

it('marks word 10 in 12:25 and keeps both references while hiding and revealing differences', async () => {
  server.use(
    http.get(getQulAssetUrl('p238.json'), () => HttpResponse.json(yusuf)),
  )

  const { user } = await openAllMatches()
  await user.click(screen.getByRole('button', { name: '12:25 · Word 10' }))
  await user.click(await screen.findByRole('button', { name: 'Compare' }))

  const original = within(screen.getByRole('region', { name: '2:58' }))
  const other = within(screen.getByRole('region', { name: '12:25' }))

  expect(original.getByRole('mark')).toHaveTextContent('ٱلۡبَابَ')
  expect(other.getByRole('mark')).toHaveTextContent('ٱلۡبَابِۚ')

  await user.click(screen.getByRole('button', { name: 'Show differences' }))

  expect(
    other.getAllByRole('group', { name: 'Different wording' })[0],
  ).toHaveTextContent('وَٱسۡتَبَقَا')

  await user.click(screen.getByRole('button', { name: 'Hide differences' }))

  expect(screen.getByRole('heading', { name: '2:58' })).toBeVisible()
  expect(screen.getByRole('heading', { name: '12:25' })).toBeVisible()
  expect(other.queryByText('وَٱسۡتَبَقَا')).toBeNull()
  expect(other.getAllByRole('img', { name: 'Hidden word' })[0]).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Reveal differences' }))

  expect(other.getByText('وَٱسۡتَبَقَا')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Hide differences' })).toBeVisible()
})

it('retries the failed 17:63 lookup with the edited phrase and compares it with 2:58', async () => {
  const { user, input } = await openAllMatches()
  const phrase = 'قال اذهب'
  const url = getQulAssetUrl('p288.json')
  server.use(
    http.get(url, () => HttpResponse.error(), { once: true }),
    http.get(url, () => HttpResponse.json(isra)),
  )

  await user.clear(input)
  await user.type(input, `${phrase}{Enter}`)
  await user.click(await screen.findByRole('button', { name: '17:63' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not verify 17:63',
  )
  expect(input).toHaveValue(phrase)
  expect(screen.queryByText('No other matches in this range.')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Retry' }))

  const compare = await screen.findByRole('button', { name: 'Compare' })
  expect(compare).toHaveFocus()

  await user.click(compare)

  expect(screen.getByRole('region', { name: '2:58' })).toBeVisible()
  const passage = screen.getByRole('region', { name: '17:63' })

  expect(passage).toHaveTextContent('قَالَ ٱذۡهَبۡ')
})

it('focuses each new match and shows the chosen passage beside the selected one in Compare', async () => {
  server.use(
    http.get(getQulAssetUrl('p102.json'), () => HttpResponse.json(nisa)),
    http.get(getQulAssetUrl('p111.json'), () => HttpResponse.json(maidah)),
  )

  const { user, word } = await selectWord()

  await user.click(screen.getByRole('button', { name: 'Find similar' }))

  const preview = within(
    await screen.findByRole('dialog', { name: 'Similar passages' }),
  )

  expect(await preview.findByText('4:154')).toBeVisible()
  expect(preview.getByRole('mark')).toHaveTextContent('ٱلۡبَابَ')
  expect(preview.queryByText('5:23')).toBeNull()

  await user.click(preview.getByRole('button', { name: 'Next match' }))

  expect(await preview.findByText('5:23')).toHaveFocus()
  expect(preview.queryByText('4:154')).toBeNull()

  await user.click(preview.getByRole('button', { name: 'All matches' }))
  await user.click(preview.getByRole('button', { name: '4:154' }))
  await user.click(await preview.findByRole('button', { name: 'Compare' }))

  expect(await preview.findByRole('region', { name: '2:58' })).toBeVisible()
  expect(preview.getByRole('heading', { name: 'Compare 4:154' })).toHaveFocus()
  expect(preview.getByRole('region', { name: '4:154' })).toBeVisible()

  await user.keyboard('{Escape}')

  expect(word).toHaveFocus()
})

it('offers retry when the other passage fails to load and shows its reference on recovery', async () => {
  const url = getQulAssetUrl('p102.json')
  server.use(
    http.get(url, () => HttpResponse.error(), { once: true }),
    http.get(url, () => HttpResponse.json(nisa)),
  )

  const { user } = await selectWord()

  await user.click(screen.getByRole('button', { name: 'Find similar' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not verify')

  await user.click(screen.getByRole('button', { name: 'Retry' }))

  expect(await screen.findByText('4:154')).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('reports no other matches for a unique word and returns to it on close', async () => {
  const { user, word } = await selectWord('وَفُومِهَا')

  await user.click(screen.getByRole('button', { name: 'Find similar' }))

  expect(await screen.findByText('No other matching passages.')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Close preview' }))

  expect(word).toHaveFocus()
})

it('opens the selected passage’s question and takeaway before disclosing the memory aid', async () => {
  const { user, word, question } = await selectWord()

  await user.click(screen.getByRole('button', { name: 'More actions' }))
  await user.click(
    screen.getByRole('button', { name: `Study ${question.question}` }),
  )

  const sheet = within(
    await screen.findByRole('dialog', { name: 'Study 2:58' }),
  )

  expect(sheet.getByRole('heading', { name: question.question })).toBeVisible()
  expect(sheet.getByText(comparison.entry.answer)).toBeVisible()
  expect(sheet.getByText('ٱلۡبَابَ')).toBeVisible()
  expect(sheet.getByText(comparison.entry.recall.reveal)).not.toBeVisible()

  await user.click(sheet.getByText('Memory aid'))

  expect(sheet.getByText(comparison.entry.recall.reveal)).toBeVisible()

  await user.click(sheet.getByRole('button', { name: 'Close study' }))

  expect(word).toHaveFocus()
})

it('keeps a linked correction visible alongside the short answer while the longer text stays folded', async () => {
  servePage()
  const takeaway = 'Start with the instruction.'
  const question = buildQuestion({
    surah: 2,
    aayah: 58,
    page: 9,
    edition: 'qul-1405h',
    word: '2:58:12',
    answer: `${takeaway} ${'More context. '.repeat(15)}`,
  })

  const correction = buildQuestion({
    parent_id: question.id,
    question: 'Which instruction?',
    answer: 'Check the order in both passages.',
    capture_details: {
      summary: 'Qaf · Example · Correction to 1 · a · b',
      qaf_works: [],
    },
  })

  server.use(
    http.get(questions, () => HttpResponse.json([question, correction])),
  )
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await user.click(await screen.findByRole('button', { name: 'ٱلۡبَابَ' }))
  await user.click(screen.getByRole('button', { name: 'More actions' }))
  await user.click(
    screen.getByRole('button', { name: `Study ${question.question}` }),
  )

  expect(screen.getByText(takeaway)).toBeVisible()
  expect(screen.getByText('Check the order in both passages.')).toBeVisible()
  expect(screen.queryByText(/More context/)).toBeNull()

  await user.click(screen.getByText('Full answer'))

  expect(await screen.findByText(/More context/)).toBeVisible()
})

it('opens the mistake form at the selected occurrence from More actions', async () => {
  const { user, word } = await selectWord('وَفُومِهَا')

  await user.click(screen.getByRole('button', { name: 'More actions' }))
  await user.click(screen.getByRole('button', { name: 'Log mistake' }))

  expect(screen.getByRole('heading', { name: 'Log mistake' })).toHaveFocus()
  const sheet = screen.getByRole('dialog', { name: 'Log mistake' })
  expect(within(sheet).getByText('2:61:20')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Cancel' }))

  expect(word).toHaveFocus()
})

it('folds a long sentence, its memory aid and reported works behind separate controls', async () => {
  servePage()
  const answer = 'Read the words in order '.repeat(12).trim()
  const question = buildQuestion({
    surah: 2,
    aayah: 58,
    page: 9,
    edition: 'qul-1405h',
    word: '2:58:12',
    answer,
    answer_support: {
      memory_cue: 'Start with the gate',
      quotation: '',
      sources: [],
    },
    capture_details: { summary: 'Qaf · Example', qaf_works: ['Sample work'] },
  })

  server.use(http.get(questions, () => HttpResponse.json([question])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await user.click(await screen.findByRole('button', { name: 'ٱلۡبَابَ' }))
  await user.click(screen.getByRole('button', { name: 'More actions' }))
  await user.click(
    screen.getByRole('button', { name: `Study ${question.question}` }),
  )

  expect(screen.queryByText(answer)).toBeNull()
  expect(screen.getByText('Start with the gate')).not.toBeVisible()
  expect(screen.getByText('Sample work')).not.toBeVisible()

  await user.click(screen.getByText('Full answer'))
  await user.click(screen.getByText('Memory aid'))
  await user.click(screen.getByText('Sources and works'))

  expect(await screen.findByText(answer)).toBeVisible()
  expect(screen.getByText('Start with the gate')).toBeVisible()
  expect(screen.getByText('Sample work')).toBeVisible()
})

it('dismisses Page notes when a reader selects a word and keeps it closed on return', async () => {
  serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )
  const word = await screen.findByRole('button', { name: 'ٱلۡبَابَ' })
  await openStudyTool(user, 'Page notes')

  await user.click(word)

  expect(screen.queryByRole('complementary', { name: 'Page notes' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Close selection' }))

  expect(word).toHaveFocus()
  expect(screen.queryByRole('complementary', { name: 'Page notes' })).toBeNull()
})
