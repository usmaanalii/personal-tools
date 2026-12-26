import { fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { server } from '../src/test-server'
import { readerAuth } from '../quran-vocabulary/test-utils/vocabulary-learning'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { renderReader } from './quran-reader.test-render'
import { buildQuestion } from '../study-library/test-utils/study-recall-testing'

test('opens a confirmed range from the Reader and returns focus after an image fails', async () => {
  const entry = buildQuestion({
    passages: [{ surah: 1, start: 1, end: 2 }],
    image_data: 'data:image/png;base64,AAAA',
    image_description: 'Two connected circles',
  })

  const unrelated = buildQuestion({
    question: 'Remembered as 1:2',
    passages: [{ surah: 1, start: 3, end: 3 }],
  })

  server.use(
    http.get(
      `${getSupabaseConfig()?.supabaseUrl}/rest/v1/prototype_study_questions`,
      ({ request }) =>
        new URL(request.url).searchParams.get('user_id') === 'eq.reader'
          ? HttpResponse.json([entry, unrelated])
          : HttpResponse.error(),
    ),
  )

  const { user } = await renderReader(readerAuth)
  const trigger = await screen.findByRole('button', {
    name: 'Study questions for 1:2',
  })

  await user.click(trigger)
  await user.click(await screen.findByText(entry.question))
  fireEvent.error(screen.getByRole('img', { name: 'Two connected circles' }))

  expect(screen.getByText('Two connected circles')).toBeVisible()
  expect(screen.getByText('Example explanation.')).toBeVisible()
  expect(screen.queryByText(unrelated.question)).not.toBeInTheDocument()

  await user.keyboard('{Escape}')

  await waitFor(() => expect(trigger).toHaveFocus())
})

test('keeps bookmarks usable during a slow lookup and shows an empty result after retry', async () => {
  const pending = Promise.withResolvers<Response>()
  const endpoint = `${getSupabaseConfig()?.supabaseUrl}/rest/v1/prototype_study_questions`
  server.use(http.get(endpoint, () => pending.promise))

  const { user } = await renderReader(readerAuth)
  const trigger = screen.getByRole('button', {
    name: 'Study questions for 1:1',
  })

  await user.click(trigger)

  expect(await screen.findByText('Loading questions…')).toBeVisible()
  await user.keyboard('{Escape}')
  const bookmark = screen.getByRole('button', { name: 'Bookmark verse 1' })
  await user.click(bookmark)
  expect(bookmark).toHaveAttribute('aria-pressed', 'true')

  pending.resolve(new HttpResponse(null, { status: 503 }))
  await user.click(trigger)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load questions',
  )
  server.use(http.get(endpoint, () => HttpResponse.json([])))
  await user.click(screen.getByRole('button', { name: 'Try again' }))

  expect(
    await screen.findByText('No linked questions for this aayah.'),
  ).toBeVisible()
})

test('links an unanswered aayah question to its full Study Library entry', async () => {
  const entry = buildQuestion({
    surah: 1,
    aayah: 1,
    edition: 'qul-1421h',
    page: 1,
    answer: null,
  })

  server.use(
    http.get(
      `${getSupabaseConfig()?.supabaseUrl}/rest/v1/prototype_study_questions`,
      () => HttpResponse.json([entry]),
    ),
  )

  const { user } = await renderReader(readerAuth)

  await user.click(
    screen.getByRole('button', { name: 'Study questions for 1:1' }),
  )
  await user.click(await screen.findByText(entry.question))

  expect(screen.getByText('Unanswered')).toBeVisible()
  expect(
    screen.getByRole('link', { name: 'Open in Study Library' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}study-library/?question=${entry.id}`,
  )
})
