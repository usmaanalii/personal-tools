import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, expect, it, onTestFinished } from 'vitest'
import { server } from '../src/test-server'
import {
  buildRemovalChangedResponse,
  buildSwitchableReaderAuth,
  learnedWordsUrl,
  mockVocabularyLearning,
  mockVocabularyPage,
  readerAuth,
} from './test-utils/vocabulary-learning'
import { resetVocabularyReader } from './test-utils/vocabulary-reader'

const occurrence = '1:1:1'
const readerPath = '/quran-vocabulary-tracker/?page=1'
const wordDetailsPath = `${readerPath}&${new URLSearchParams({ view: 'word', word: occurrence })}`
const meaning = 'In the name'
const learnedAt = '2026-12-20T14:30:00.000Z'
const removalId = '18300000-0000-4000-8000-000000000099'

afterEach(resetVocabularyReader)

async function findWordDetails() {
  return within(await screen.findByRole('dialog', { name: 'Word meaning' }))
}

it('offers sign-in with a return link to the translated word', async () => {
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  renderAtPath(wordDetailsPath)
  await screen.findByText(meaning)

  const link = await screen.findByRole('link', {
    name: 'Sign in to track words',
  })

  expect(link).toHaveAttribute(
    'href',
    `/sign-in/?${new URLSearchParams({ returnTo: wordDetailsPath })}`,
  )
})

it('clears the previous reader’s known status while the new account loads', async () => {
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  const { auth, switchAccount } = buildSwitchableReaderAuth()
  const newStatus = Promise.withResolvers<void>()
  onTestFinished(() => newStatus.resolve())
  server.use(
    http.post(`${learnedWordsUrl}/status`, async ({ request }) => {
      if (request.headers.get('authorization') === 'Bearer first-session') {
        return HttpResponse.json({ items: [{ occurrence, status: 'known' }] })
      }

      await newStatus.promise

      return HttpResponse.json({ items: [{ occurrence, status: 'unknown' }] })
    }),
  )
  renderAtPath(wordDetailsPath, auth)
  const dialog = await findWordDetails()
  await dialog.findByText('Known')

  act(switchAccount)

  expect(screen.queryByText('Known')).toBeNull()
  newStatus.resolve()
  expect(
    await screen.findByRole('button', { name: 'Mark as known' }),
  ).toBeVisible()
})

it('shows the meaning without a sign-in prompt when learning is disabled', async () => {
  mockVocabularyPage({
    learningEnabled: false,
    meanings: { [occurrence]: meaning },
  })

  renderAtPath(wordDetailsPath)

  expect(await screen.findByText(meaning)).toBeVisible()
  expect(
    screen.queryByRole('link', { name: 'Sign in to track words' }),
  ).toBeNull()
})

it('shows why an unverified word cannot be marked as known', async () => {
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  mockVocabularyLearning({ occurrence, getPageStatus: () => 'unresolved' })

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()

  expect(await dialog.findByText(meaning)).toBeVisible()
  expect(
    await dialog.findByText('Word identity cannot be verified.'),
  ).toBeVisible()
  expect(dialog.queryByRole('button', { name: 'Mark as known' })).toBeNull()
})

it('marks the action busy until the server confirms Known in word details', async () => {
  const user = userEvent.setup()
  const confirmation = Promise.withResolvers<void>()
  onTestFinished(() => confirmation.resolve())

  const knownOccurrences = new Set<string>()
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  mockVocabularyLearning({
    occurrence,
    getPageStatus: () =>
      knownOccurrences.has(occurrence) ? 'known' : 'unknown',
  })

  server.use(
    http.put(`${learnedWordsUrl}/${occurrence}`, async () => {
      await confirmation.promise
      knownOccurrences.add(occurrence)

      return HttpResponse.json({ occurrence, learnedAt })
    }),
  )

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()
  await dialog.findByText(meaning)

  await user.click(await dialog.findByRole('button', { name: 'Mark as known' }))

  expect(
    dialog.getByRole('button', { name: 'Mark as known', busy: true }),
  ).toHaveAttribute('aria-disabled', 'true')
  expect(dialog.queryByText('Known')).not.toBeInTheDocument()

  confirmation.resolve()

  expect(await dialog.findByText('Known')).toBeVisible()
})

it('marks the word known when retrying a failed save succeeds', async () => {
  const user = userEvent.setup()
  const learned = new Set<string>()
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  mockVocabularyLearning({
    occurrence,
    getPageStatus: () => (learned.has(occurrence) ? 'known' : 'unknown'),
    learn: () => {
      return HttpResponse.json(
        { error: 'temporarily_unavailable' },
        { status: 503 },
      )
    },
  })

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()
  await user.click(await dialog.findByRole('button', { name: 'Mark as known' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Could not save this change.',
  )
  expect(dialog.queryByText('Known')).not.toBeInTheDocument()

  server.use(
    http.put(`${learnedWordsUrl}/${occurrence}`, () => {
      learned.add(occurrence)

      return HttpResponse.json({ occurrence, learnedAt })
    }),
  )
  await user.click(dialog.getByRole('button', { name: 'Try again' }))

  expect(await dialog.findByText('Known')).toBeVisible()
  expect(dialog.queryByRole('alert')).not.toBeInTheDocument()
})

it('offers sign-in back to the same word when the session expires during a save', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  mockVocabularyLearning({
    occurrence,
    getPageStatus: () => 'unknown',
    learn: () => new HttpResponse(null, { status: 401 }),
  })
  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()

  await user.click(await dialog.findByRole('button', { name: 'Mark as known' }))

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Your session expired. This word is still unmarked.',
  )
  expect(dialog.getByRole('link', { name: 'Sign in again' })).toHaveAttribute(
    'href',
    `/sign-in/?${new URLSearchParams({ returnTo: wordDetailsPath, reason: 'expired' })}`,
  )
  expect(dialog.getByText(meaning)).toBeVisible()
})

it('restores the Known state through Undo after removing a word with no translation', async () => {
  const user = userEvent.setup()
  const knownOccurrences = new Set([occurrence])
  mockVocabularyPage({ meanings: {} })
  mockVocabularyLearning({
    occurrence,
    getPageStatus: () =>
      knownOccurrences.has(occurrence) ? 'known' : 'unknown',
    remove: () => {
      knownOccurrences.delete(occurrence)

      return HttpResponse.json({ removalId })
    },
    undo: (submittedRemovalId) => {
      expect(submittedRemovalId).toBe(removalId)
      knownOccurrences.add(occurrence)

      return HttpResponse.json({ occurrence, learnedAt })
    },
  })

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()

  await user.click(
    await dialog.findByRole('button', { name: 'Remove from known words' }),
  )
  await user.click(await dialog.findByRole('button', { name: 'Undo removal' }))

  expect(await dialog.findByText('Known')).toBeVisible()
})

it('keeps the Known description when the reader turns off highlighting', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: {} })
  mockVocabularyLearning({ occurrence, getPageStatus: () => 'known' })

  renderAtPath(readerPath, readerAuth)
  const learnedWord = await screen.findByRole('button', {
    name: 'بِسۡمِ',
    description: 'Known',
  })
  await user.click(screen.getByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Reading settings' }))
  const toggle = screen.getByRole('button', {
    name: /^Highlight known words/,
    pressed: true,
  })

  await user.click(toggle)

  expect(toggle).toHaveAttribute('aria-pressed', 'false')
  expect(learnedWord).toHaveAccessibleDescription('Known')
})

it('focuses Remove from known words after keyboard activation of Undo removal', async () => {
  const user = userEvent.setup()
  const knownOccurrences = new Set([occurrence])
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  mockVocabularyLearning({
    occurrence,
    getPageStatus: () =>
      knownOccurrences.has(occurrence) ? 'known' : 'unknown',
    remove: () => {
      knownOccurrences.delete(occurrence)

      return HttpResponse.json({ removalId })
    },
    undo: (submittedRemovalId) => {
      expect(submittedRemovalId).toBe(removalId)
      knownOccurrences.add(occurrence)

      return HttpResponse.json({ occurrence, learnedAt })
    },
  })

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()
  await dialog.findByText(meaning)
  await user.click(
    await dialog.findByRole('button', { name: 'Remove from known words' }),
  )
  await user.tab()
  expect(dialog.getByRole('button', { name: 'Undo removal' })).toHaveFocus()

  await user.keyboard('{Enter}')

  expect(
    await dialog.findByRole('button', { name: 'Remove from known words' }),
  ).toHaveFocus()
})

it('shows the latest known status when the reader regains focus', async () => {
  const knownOccurrences = new Set<string>()
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  mockVocabularyLearning({
    occurrence,
    getPageStatus: () =>
      knownOccurrences.has(occurrence) ? 'known' : 'unknown',
  })

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()
  await dialog.findByRole('button', { name: 'Mark as known' })

  knownOccurrences.add(occurrence)
  window.dispatchEvent(new Event('focus'))

  expect(await dialog.findByText('Known')).toBeVisible()
})

it('focuses Remove from known words when a retry confirms the word is known', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  mockVocabularyLearning({ occurrence, getPageStatus: () => 'unavailable' })

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()
  const retry = await dialog.findByRole('button', { name: 'Retry known words' })
  mockVocabularyLearning({ occurrence, getPageStatus: () => 'known' })
  retry.focus()

  await user.keyboard('{Enter}')

  expect(
    await dialog.findByRole('button', { name: 'Remove from known words' }),
  ).toHaveFocus()
})

it('offers to mark a translated word as known again or undo its removal', async () => {
  const user = userEvent.setup()
  const knownOccurrences = new Set([occurrence])
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  mockVocabularyLearning({
    occurrence,
    getPageStatus: () =>
      knownOccurrences.has(occurrence) ? 'known' : 'unknown',
    remove: () => {
      knownOccurrences.delete(occurrence)

      return HttpResponse.json({ removalId })
    },
  })

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()

  await user.click(
    await dialog.findByRole('button', { name: 'Remove from known words' }),
  )

  expect(
    await dialog.findByRole('button', { name: 'Mark as known' }),
  ).toHaveAttribute('aria-disabled', 'false')
  expect(dialog.getByRole('button', { name: 'Undo removal' })).toHaveAttribute(
    'aria-disabled',
    'false',
  )
})

it('focuses Word meaning when a retry leaves no learning action', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: {} })
  mockVocabularyLearning({ occurrence, getPageStatus: () => 'unavailable' })

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()
  const retry = await dialog.findByRole('button', { name: 'Retry known words' })
  mockVocabularyLearning({ occurrence, getPageStatus: () => 'unknown' })
  retry.focus()

  await user.keyboard('{Enter}')

  await waitFor(() =>
    expect(dialog.getByRole('heading', { name: 'Word meaning' })).toHaveFocus(),
  )
})

it('refreshes the known status and page coverage when Undo conflicts with a newer change', async () => {
  const user = userEvent.setup()
  const knownOccurrences = new Set([occurrence])
  mockVocabularyPage({ meanings: {} })
  mockVocabularyLearning({
    occurrence,
    getPageStatus: () =>
      knownOccurrences.has(occurrence) ? 'known' : 'unknown',
    remove: () => {
      knownOccurrences.delete(occurrence)

      return HttpResponse.json({ removalId })
    },
    undo: (submittedRemovalId) => {
      expect(submittedRemovalId).toBe(removalId)
      knownOccurrences.add(occurrence)

      return buildRemovalChangedResponse()
    },
  })

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()
  await user.click(
    await dialog.findByRole('button', { name: 'Remove from known words' }),
  )

  await user.click(await dialog.findByRole('button', { name: 'Undo removal' }))

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'This word changed. The removal can no longer be undone.',
  )
  expect(await dialog.findByText('Known', { exact: true })).toBeVisible()
  expect(dialog.queryByRole('button', { name: 'Undo removal' })).toBeNull()

  await user.click(dialog.getByRole('button', { name: 'Close word details' }))
  await user.click(screen.getByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Reading settings' }))

  expect(screen.getByText('Page coverage: 100% confirmed')).toBeVisible()
})

it('clears the undo offer when another device has already relearned the word', async () => {
  const user = userEvent.setup()
  const knownOccurrences = new Set([occurrence])
  mockVocabularyPage({ meanings: {} })
  mockVocabularyLearning({
    occurrence,
    getPageStatus: () =>
      knownOccurrences.has(occurrence) ? 'known' : 'unknown',
    remove: () => {
      knownOccurrences.delete(occurrence)

      return HttpResponse.json({ removalId })
    },
  })

  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()
  await user.click(
    await dialog.findByRole('button', { name: 'Remove from known words' }),
  )
  await dialog.findByRole('button', { name: 'Undo removal' })

  knownOccurrences.add(occurrence)
  window.dispatchEvent(new Event('focus'))

  expect(await dialog.findByText('Known', { exact: true })).toBeVisible()
  expect(dialog.queryByRole('button', { name: 'Undo removal' })).toBeNull()
})

it('opens origin word details without changing the saved reading page', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  localStorage.setItem('quran-vocabulary-page', '42')

  renderAtPath(`${wordDetailsPath}&origin=1`)

  const dialog = await findWordDetails()
  expect(await dialog.findByText(meaning)).toBeVisible()
  await user.click(dialog.getByRole('button', { name: 'Close word details' }))
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  )
  expect(localStorage.getItem('quran-vocabulary-page')).toBe('42')
})

it('links to learned vocabulary from the reader’s page controls', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: {} })

  renderAtPath(readerPath)

  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  expect(screen.getByRole('link', { name: 'Vocabulary' })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/library/`,
  )
})

it('updates word details after returning from a library visit that removed the word', async () => {
  const knownOccurrences = new Set([occurrence])
  mockVocabularyPage({ meanings: { [occurrence]: meaning } })
  mockVocabularyLearning({
    occurrence,
    getPageStatus: () =>
      knownOccurrences.has(occurrence) ? 'known' : 'unknown',
  })
  renderAtPath(wordDetailsPath, readerAuth)
  const dialog = await findWordDetails()
  await dialog.findByRole('button', { name: 'Remove from known words' })
  knownOccurrences.delete(occurrence)

  fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))

  expect(
    await dialog.findByRole('button', { name: 'Mark as known' }),
  ).toBeVisible()
})
