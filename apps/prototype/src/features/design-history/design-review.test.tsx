import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { DesignReview } from './design-review'
import type { DesignReviewStore, SavedDecision } from './design-review-store'

const recordId = 'vocabulary-reading-and-learning'
const sourceRevision = 'a'.repeat(40)

function buildReview() {
  const question = {
    id: 'word-lookup',
    title: 'Word details',
    question: 'How should a word open?',
    options: [
      {
        id: 'bottom-sheet',
        label: 'Approve the bottom sheet',
        evidence: 'panel',
      },
      {
        id: 'keep-current',
        label: 'Keep full-screen details',
        evidence: 'full-screen',
      },
    ],
    figures: [
      {
        id: 'panel',
        src: '/bottom-sheet.png',
        alt: 'Word meaning in a bottom sheet',
        state: 'Bottom sheet',
        viewport: '390 CSS px',
        revision: sourceRevision,
      },
      {
        id: 'full-screen',
        src: '/full-screen.png',
        alt: 'Word meaning in a full-screen dialog',
        state: 'Full-screen details',
        viewport: '390 CSS px',
        revision: sourceRevision,
      },
    ],
  }
  const entries: SavedDecision[] = []
  const store: DesignReviewStore = {
    async load() {
      return entries
    },
    watchAccess(listener) {
      listener('owner')

      return () => {}
    },
    async save(decision) {
      const saved = { ...decision, decided_at: '2026-12-21T20:00:00Z' }
      entries.push(saved)

      return saved
    },
  }

  return { question, store }
}

test('shows the same image letter on the answer and its selected screenshot', async () => {
  const user = userEvent.setup()
  const { question, store } = buildReview()

  render(
    <DesignReview
      recordId={recordId}
      questions={[{ ...question, options: [...question.options].reverse() }]}
      store={store}
    />,
  )

  const answerLabel = 'Image B · Keep full-screen details'
  await user.click(await screen.findByRole('radio', { name: answerLabel }))
  await user.click(screen.getByRole('button', { name: 'Publish decision' }))

  const selected = await screen.findByRole('figure', {
    name: 'Selected design',
  })
  expect(
    within(selected).getByRole('link', {
      name: 'Open screenshot: Image B · Full-screen details',
    }),
  ).toHaveAttribute('href', '/full-screen.png')
  expect(within(selected).getByText('Image B')).toBeVisible()
  expect(
    within(
      screen.getByRole('list', { name: 'Word details decision history' }),
    ).getByText(answerLabel),
  ).toBeVisible()
})

test('shows the published answer and its permanent link after reopening the design record', async () => {
  const user = userEvent.setup()
  const { question, store } = buildReview()
  const { unmount } = render(
    <DesignReview recordId={recordId} questions={[question]} store={store} />,
  )
  const review = within(screen.getByRole('region', { name: 'Word details' }))

  await user.click(
    await review.findByRole('radio', {
      name: 'Image A · Approve the bottom sheet',
    }),
  )
  await user.type(
    review.getByRole('textbox', { name: 'Rationale (optional)' }),
    'Keep the mushaf visible.',
  )
  await user.click(review.getByRole('button', { name: 'Publish decision' }))
  const firstLink = await review.findByRole('link', {
    name: 'Link to this decision',
  })
  const href = firstLink.getAttribute('href')
  unmount()
  render(
    <DesignReview recordId={recordId} questions={[question]} store={store} />,
  )

  expect(
    screen.getByRole('img', { name: 'Word meaning in a bottom sheet' }),
  ).toBeVisible()
  expect(await screen.findByText('Keep the mushaf visible.')).toBeVisible()
  expect(
    await screen.findByRole('link', { name: 'Link to this decision' }),
  ).toHaveAttribute('href', href)
  expect(href).toMatch(/#decision-[0-9a-f-]{36}$/)
})

test('asks a signed-out reviewer to sign in and keeps the choices readable', async () => {
  const { question, store } = buildReview()

  render(
    <DesignReview
      recordId={recordId}
      questions={[question]}
      store={{
        ...store,
        watchAccess(listener) {
          listener('guest')

          return () => {}
        },
      }}
    />,
  )

  expect(
    await screen.findByRole('link', { name: 'Sign in to publish a decision' }),
  ).toHaveAttribute('href', expect.stringMatching(/\/sign-in\/$/))
  expect(screen.getByText('Image A · Approve the bottom sheet')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Publish decision' }),
  ).not.toBeInTheDocument()
})

test('collapses an answered question and lets the owner reopen it to change the decision', async () => {
  const user = userEvent.setup()
  const { question, store } = buildReview()

  render(
    <DesignReview recordId={recordId} questions={[question]} store={store} />,
  )

  await user.click(
    await screen.findByRole('radio', {
      name: 'Image A · Approve the bottom sheet',
    }),
  )
  await user.click(screen.getByRole('button', { name: 'Publish decision' }))

  const change = await screen.findByText('Change decision', { exact: true })

  expect(change).toHaveFocus()
  expect(
    screen.getByRole('link', { name: 'Link to this decision' }),
  ).toBeVisible()
  const answer = screen.getByLabelText('Image A · Approve the bottom sheet')
  expect(answer).not.toBeVisible()

  await user.click(change)

  expect(answer).toBeVisible()
})

test('shows only the latest screenshot after the reviewer changes the decision', async () => {
  const user = userEvent.setup()
  const { question, store } = buildReview()

  render(
    <DesignReview recordId={recordId} questions={[question]} store={store} />,
  )

  await user.click(
    await screen.findByRole('radio', {
      name: 'Image A · Approve the bottom sheet',
    }),
  )
  await user.click(screen.getByRole('button', { name: 'Publish decision' }))
  const change = await screen.findByText('Change decision', { exact: true })
  await user.click(change)
  await user.click(
    screen.getByRole('radio', { name: 'Image B · Keep full-screen details' }),
  )
  await user.click(screen.getByRole('button', { name: 'Publish decision' }))

  const selected = await screen.findByRole('figure', {
    name: 'Selected design',
  })
  expect(
    within(selected).getByRole('img', {
      name: 'Word meaning in a full-screen dialog',
    }),
  ).toBeVisible()
  expect(
    screen.getByAltText('Word meaning in a bottom sheet'),
  ).not.toBeVisible()
})
