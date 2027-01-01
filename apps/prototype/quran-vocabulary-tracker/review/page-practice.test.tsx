import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'
import {
  fontIntegrity,
  getQulAssetUrl,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import {
  mockChoicePage,
  mockVocabularyPage,
  learnedWordsUrl,
  readerAuth,
} from '../test-utils/vocabulary-learning'
import {
  mockNativeDialog,
  resetVocabularyReader,
} from '../test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

function mockPassage(lastMeaning = ' ') {
  mockVocabularyPage({
    meanings: {
      '1:1:1': 'In the name',
      '1:1:2': 'of Allah',
      '1:1:3': lastMeaning,
    },
  })
  server.use(
    http.get(getQulAssetUrl('p1.json'), () =>
      HttpResponse.json({
        page: 1,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: true,
            tokens: [
              { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' },
              { glyph: '', ref: '1:1:2', text: 'ٱللَّهِ' },
              { glyph: '', ref: '1:1:3', text: 'ٱلرَّحۡمَٰنِ' },
            ],
          },
        ],
      }),
    ),
  )
}

async function openReview(auth?: typeof readerAuth, page = 1) {
  mockNativeDialog()
  const user = userEvent.setup()
  renderAtPath(`/personal-tools/quran-vocabulary-tracker/?page=${page}`, auth)
  await act(() => vi.dynamicImportSettled())

  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Review' }))

  return {
    user,
    review: within(screen.getByRole('dialog', { name: 'Review' })),
  }
}

test('enables Start review after choosing an unmarked word without showing its meaning', async () => {
  mockVocabularyPage({ meanings: { '1:1:1': 'In the name' } })
  const { user, review } = await openReview()
  const word = await review.findByRole('checkbox', { name: /1:1:1/ })
  const start = review.getByRole('button', { name: 'Start review' })
  expect(start).toBeDisabled()

  await user.click(word)

  expect(start).toBeEnabled()
  expect(review.getByText('بِسۡمِ')).toBeVisible()
  expect(review.queryByText('In the name')).not.toBeInTheDocument()
})

test('reveals the meaning on request, counts a remembered word and returns focus to the reader', async () => {
  mockVocabularyPage({ meanings: { '1:1:1': 'In the name' } })
  const { user, review } = await openReview()
  await user.click(await review.findByRole('checkbox', { name: /1:1:1/ }))

  await user.click(review.getByRole('button', { name: 'Start review' }))

  expect(review.getByText('Word 1 of 1')).toBeVisible()
  expect(review.getByText('بِسۡمِ')).toBeVisible()
  expect(review.queryByText('In the name')).not.toBeInTheDocument()
  expect(review.queryByRole('button', { name: 'I remembered' })).toBeNull()

  await user.click(review.getByRole('button', { name: 'Reveal meaning' }))

  expect(review.getByText('In the name')).toHaveFocus()

  await user.click(review.getByRole('button', { name: 'I remembered' }))

  expect(review.getByText('1 remembered')).toBeVisible()
  expect(review.queryByText('0 missed')).toBeNull()
  expect(review.queryByText('First attempt')).toBeNull()
  expect(review.queryByText(/^Hints used:/)).toBeNull()
  expect(review.getByRole('heading', { name: 'All correct' })).toHaveFocus()
  expect(review.queryByRole('button', { name: /Retry/ })).toBeNull()

  await user.click(review.getByRole('button', { name: 'Back to reading' }))

  expect(screen.getByRole('button', { name: 'Show controls' })).toHaveFocus()
  expect(window.location.search).toContain('page=1')
})

test('shows choice coverage and keeps both words when switching back to Guided recall', async () => {
  mockPassage('the Most Gracious')
  const { user, review } = await openReview()
  const press = (name: string) =>
    user.click(review.getByRole('button', { name }))

  await user.click(await review.findByRole('checkbox', { name: /1:1:1/ }))
  await press('Multiple choice')

  expect(review.getByText(/No selected words have choices/)).toBeVisible()
  expect(review.getByRole('button', { name: 'Start review' })).toBeDisabled()

  await user.click(review.getByRole('checkbox', { name: /1:1:3/ }))

  expect(review.getByText(/Choices available for 1 of 2 words/)).toBeVisible()
  expect(
    review.getByRole('button', { name: 'Start with 1 word' }),
  ).toBeEnabled()

  await press('Guided recall')
  await press('Start review')

  expect(review.getByText('Word 1 of 2')).toBeVisible()
  expect(review.getByText('بِسۡمِ')).toBeVisible()
})

async function startGuestReviewOnPageThree(
  mode: 'guided' | 'choice' = 'guided',
) {
  mockChoicePage()

  const { user, review } = await openReview(undefined, 3)
  const press = (name: string) =>
    user.click(review.getByRole('button', { name }))

  await user.click(await review.findByRole('checkbox', { name: /2:7:4/ }))
  await user.click(review.getByRole('checkbox', { name: /2:7:6/ }))

  if (mode === 'choice') await press('Multiple choice')

  await press('Start review')

  return { press, review, user }
}

test('opens choices on every card and on retry while keeping the first score', async () => {
  const { press, review, user } = await startGuestReviewOnPageThree('choice')

  await press('their hearts')
  await press('Next word')
  await press('their vision')
  await press('See results')

  expect(review.getByText('1 recognised')).toBeVisible()
  expect(review.getByText('1 missed')).toBeVisible()
  expect(review.getByRole('heading', { name: 'Round complete' })).toHaveFocus()

  const missed = within(
    review.getByRole('region', { name: 'Try this word again' }),
  )

  expect(missed.getByText('سَمۡعِهِمۡۖ')).toBeVisible()
  expect(missed.getByText('their hearing')).toBeVisible()
  expect(review.queryByText('their hearts')).toBeNull()

  await user.click(review.getByText('Recognised word'))

  expect(await review.findByText('قُلُوبِهِمۡ')).toBeVisible()
  expect(review.getByText('their hearts')).toBeVisible()

  await press('Retry 1 word')

  expect(review.getByText('Word 1 of 1')).toBeVisible()
  expect(review.getByRole('button', { name: 'their hearing' })).toBeVisible()

  await press('their hearing')
  await press('See results')

  const first = review.getByRole('region', { name: 'First attempt' })

  expect(within(first).getByText('1 missed')).toBeVisible()
  expect(
    review.getByRole('heading', { name: 'All correct on retry' }),
  ).toHaveFocus()
  expect(review.queryByText('0 missed')).toBeNull()
})

test('focuses the missed words list with both meanings and starts a two-word retry', async () => {
  const { press, review, user } = await startGuestReviewOnPageThree('choice')

  await press('their hearing')
  await press('Next word')
  await press('I don’t know')
  await press('See results')

  const list = review.getByRole('list', { name: 'Missed words' })
  const [hearts, hearing] = within(list).getAllByRole('listitem')

  expect(hearts).toHaveTextContent('قُلُوبِهِمۡ')
  expect(hearts).toHaveTextContent('their hearts')
  expect(hearing).toHaveTextContent('سَمۡعِهِمۡۖ')
  expect(hearing).toHaveTextContent('their hearing')
  expect(review.queryByText('Try this word again')).toBeNull()

  await user.tab()

  expect(list).toHaveFocus()

  await press('Retry 2 words')

  expect(review.getByText('Word 1 of 2')).toBeVisible()
  expect(review.getByText('Which meaning fits here?')).toHaveFocus()
})

test('counts a correct choice as recognised and hides choices on the next word', async () => {
  const { press, review } = await startGuestReviewOnPageThree()
  expect(review.queryByText('their hearts')).toBeNull()

  await press('Show choices')

  expect(review.getByRole('button', { name: 'their hearing' })).toBeVisible()
  expect(review.getByRole('button', { name: 'their vision' })).toBeVisible()

  await press('their hearts')

  expect(review.getByText('You recognised it')).toHaveFocus()
  expect(review.queryByRole('button', { name: 'Skip' })).toBeNull()

  await press('Next word')

  expect(review.getByText('Word 2 of 2')).toHaveFocus()
  expect(review.queryByText('their hearing')).toBeNull()

  await press('Skip')

  expect(review.getByText('1 recognised')).toBeVisible()
  expect(review.queryByText('0 remembered')).toBeNull()
  expect(review.getByText('1 skipped')).toBeVisible()
  expect(review.getByRole('heading', { name: 'Round complete' })).toHaveFocus()
})

test('shows the correction for a wrong choice and keeps the first miss after retry', async () => {
  const { press, review } = await startGuestReviewOnPageThree()
  await press('Show the aayah')
  await press('Show choices')

  await press('their vision')

  const feedback = review.getByRole('heading', { name: 'Review again' })
  expect(feedback).toHaveFocus()
  expect(review.getByText('their vision')).toBeVisible()
  expect(review.getByText('their hearts')).toBeVisible()
  expect(review.queryByRole('button', { name: 'their hearts' })).toBeNull()

  await press('Next word')
  await press('Skip')
  await press('Retry 1 word')
  await press('Show choices')
  await press('their hearts')
  await press('See results')

  const first = within(review.getByRole('region', { name: 'First attempt' }))
  expect(first.getByText('1 missed')).toBeVisible()
  expect(first.getByText('Hints used: 1')).toBeVisible()
  expect(review.getByText('1 recognised')).toBeVisible()
})

test('counts “I don’t know” as missed and shows the answer', async () => {
  const { press, review } = await startGuestReviewOnPageThree()
  await press('Skip')
  await press('Show choices')

  await press('I don’t know')

  expect(review.getByText('their hearing')).toBeVisible()
  expect(review.queryByText('Your answer')).toBeNull()

  await press('See results')

  expect(review.getByText('1 missed')).toBeVisible()
  expect(review.getByText('1 skipped')).toBeVisible()
  expect(review.queryByText(/^Hints used:/)).toBeNull()
})

test('retries only the missed word, keeping the first miss and skip after a successful retry', async () => {
  mockPassage()
  const { user, review } = await openReview()
  const press = (name: string) =>
    user.click(review.getByRole('button', { name }))
  await user.click(await review.findByRole('checkbox', { name: /1:1:1/ }))
  await user.click(review.getByRole('checkbox', { name: /1:1:2/ }))
  expect(review.queryByRole('checkbox', { name: /1:1:3/ })).toBeNull()

  await press('Start review')
  await press('Reveal meaning')
  await press('Review again')

  expect(review.getByText('Word 2 of 2')).toHaveFocus()
  expect(review.queryByText('of Allah')).toBeNull()

  await press('Skip')
  await press('Retry 1 word')

  expect(review.getByText('Word 1 of 1')).toBeVisible()
  expect(review.getByText('بِسۡمِ')).toBeVisible()
  expect(review.queryByText('In the name')).toBeNull()

  await press('Reveal meaning')
  await press('I remembered')

  const first = within(review.getByRole('region', { name: 'First attempt' }))
  expect(first.getByText('1 missed')).toBeVisible()
  expect(first.getByText('1 skipped')).toBeVisible()
  expect(review.getByText('1 remembered')).toBeVisible()
  expect(review.queryByRole('button', { name: /Retry/ })).toBeNull()
})

test('shows the surrounding aayah without English and counts a hint separately from recall', async () => {
  mockPassage()
  const { user, review } = await openReview()
  await user.click(await review.findByRole('checkbox', { name: /1:1:1/ }))
  await user.click(review.getByRole('button', { name: 'Start review' }))
  expect(review.queryByText('ٱللَّهِ')).toBeNull()

  await user.click(review.getByRole('button', { name: 'Show the aayah' }))

  expect(review.getByText('ٱللَّهِ')).toBeVisible()
  expect(review.queryByText('In the name')).toBeNull()

  await user.click(review.getByRole('button', { name: 'Reveal meaning' }))
  await user.click(review.getByRole('button', { name: 'I remembered' }))

  expect(review.getByText('1 remembered')).toBeVisible()
  expect(review.getByText('Hints used: 1')).toBeVisible()
})

test('Mushaf practice starts with the passage and target, without revealing the answer or counting a hint', async () => {
  mockPassage()
  const { user, review } = await openReview()
  await user.click(await review.findByRole('checkbox', { name: /1:1:2/ }))
  await user.click(review.getByRole('button', { name: 'In the Mushaf' }))

  await user.click(review.getByRole('button', { name: 'Start review' }))

  const page = within(review.getByRole('region', { name: 'Mushaf page 1' }))
  expect(await page.findByText('بِسۡمِ')).toBeInTheDocument()
  expect(page.getByText('ٱللَّهِ')).toBeInTheDocument()
  expect(review.queryByText('1:1 · Word 2')).not.toBeInTheDocument()
  expect(review.queryByText('of Allah')).toBeNull()
  expect(review.queryByRole('button', { name: 'Show the aayah' })).toBeNull()

  await user.click(review.getByRole('button', { name: 'Reveal meaning' }))
  expect(review.getByText('of Allah')).toBeVisible()

  await user.click(review.getByRole('button', { name: 'I remembered' }))

  expect(review.getByText('1 remembered')).toBeVisible()
  expect(review.queryByText(/^Hints used:/)).toBeNull()
})

test('offers Known and still-learning words together and excludes unverified occurrences', async () => {
  mockPassage()
  server.use(
    http.get(getQulAssetUrl('english-wbw-translation.json', 'qul'), () =>
      HttpResponse.json({
        '1:1:1': 'In the name',
        '1:1:2': 'of Allah',
        '1:1:3': 'the Most Gracious',
      }),
    ),
    http.post(`${learnedWordsUrl}/status`, () =>
      HttpResponse.json({
        items: [
          { occurrence: '1:1:1', status: 'known' },
          { occurrence: '1:1:2', status: 'unknown' },
          { occurrence: '1:1:3', status: 'unresolved' },
        ],
      }),
    ),
  )

  const { review } = await openReview(readerAuth)

  expect(
    await review.findByRole('checkbox', { name: /1:1:1\s*Known/ }),
  ).toBeEnabled()
  expect(review.getByRole('checkbox', { name: /1:1:2/ })).toBeEnabled()
  expect(review.queryByRole('checkbox', { name: /1:1:3/ })).toBeNull()
})

test('offers a retry when meanings fail and restores the picker when they load', async () => {
  mockVocabularyPage({ meanings: { '1:1:1': 'In the name' } })
  server.use(
    http.get(
      getQulAssetUrl('english-wbw-translation.json', 'qul'),
      () => HttpResponse.error(),
      { once: true },
    ),
  )

  const { user, review } = await openReview()

  expect(await review.findByRole('alert')).toHaveTextContent(
    'Could not load words',
  )

  await user.click(review.getByRole('button', { name: 'Retry' }))

  expect(await review.findByRole('checkbox', { name: /1:1:1/ })).toBeVisible()
  expect(review.queryByRole('alert')).toBeNull()
})

test('explains when the page has no words with a usable meaning', async () => {
  mockVocabularyPage({ meanings: {} })

  const { review } = await openReview()

  expect(
    await review.findByText('No words with verified meanings on this page.'),
  ).toBeVisible()
  expect(review.queryByRole('button', { name: 'Start review' })).toBeNull()
})

test('shows a verification failure and waits for the account retry before offering Known words', async () => {
  mockVocabularyPage({ meanings: { '1:1:1': 'In the name' } })
  const retry = Promise.withResolvers<void>()
  server.use(
    http.post(`${learnedWordsUrl}/status`, () => HttpResponse.error(), {
      once: true,
    }),
    http.post(`${learnedWordsUrl}/status`, async () => {
      await retry.promise

      return HttpResponse.json({
        items: [{ occurrence: '1:1:1', status: 'known' }],
      })
    }),
  )

  const { user, review } = await openReview(readerAuth)

  expect(await review.findByRole('alert')).toHaveTextContent(
    'Could not verify words',
  )

  await user.click(review.getByRole('button', { name: 'Retry' }))

  expect(review.getByRole('status')).toHaveTextContent('Loading words')
  expect(review.queryByRole('checkbox')).toBeNull()

  retry.resolve()
  expect(await review.findByRole('checkbox', { name: /Known/ })).toBeVisible()
})

test('shows the selection count after deselecting a word and starts with just the remaining word', async () => {
  mockPassage()
  const { user, review } = await openReview()
  const first = await review.findByRole('checkbox', { name: /1:1:1/ })
  await user.click(first)
  await user.click(review.getByRole('checkbox', { name: /1:1:2/ }))

  await user.click(first)

  expect(review.getByText('1 selected')).toBeVisible()

  await user.click(review.getByRole('button', { name: 'Start review' }))

  expect(review.getByText('Word 1 of 1')).toBeVisible()
  expect(review.getByText('ٱللَّهِ')).toBeVisible()
})

test('provides a visible Back to reading action after the round and clears results on leaving', async () => {
  mockVocabularyPage({ meanings: { '1:1:1': 'In the name' } })
  const { user, review } = await openReview()
  await user.click(await review.findByRole('checkbox', { name: /1:1:1/ }))
  await user.click(review.getByRole('button', { name: 'Start review' }))
  await user.click(review.getByRole('button', { name: 'Skip' }))

  await user.click(review.getByText('Back to reading'))
  await user.click(screen.getByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Review' }))

  expect(
    await screen.findByRole('checkbox', { name: /1:1:1/ }),
  ).not.toBeChecked()
  expect(screen.queryByText('Round complete')).toBeNull()
})

test('identifies the highlighted Arabic word for screen readers in Mushaf mode', async () => {
  mockPassage()
  const { user, review } = await openReview()
  await user.click(await review.findByRole('checkbox', { name: /1:1:2/ }))
  await user.click(review.getByRole('button', { name: 'In the Mushaf' }))

  await user.click(review.getByRole('button', { name: 'Start review' }))

  expect(
    review.getByRole('heading', { name: /Word 1 of 1.*ٱللَّهِ/ }),
  ).toHaveFocus()
})
