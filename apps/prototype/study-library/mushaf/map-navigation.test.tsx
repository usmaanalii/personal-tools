import { screen, within } from '@testing-library/react'
import { expect, it, onTestFinished } from 'vitest'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { buildQuestion } from '../test-utils/study-recall-testing'
import { editionPages, serveStudyEditions } from '../test-utils/study-editions'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'
import {
  questions,
  renderStudyLibraryPage,
} from '../test-utils/study-library-testing'

it('re-enables the passage link after a map section interrupts navigation', async () => {
  onTestFinished(() => localStorage.clear())
  serveStudyEditions()
  const question = buildQuestion({
    edition: 'foundation-1441h',
    page: 3,
    surah: 2,
    aayah: 5,
    passages: [{ surah: 2, start: 6, end: 6 }],
  })

  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(questions, () => HttpResponse.json([question])),
    http.get(`${editionPages}/3`, () => pending.promise),
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
  )

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?view=library`,
  )

  const link = await screen.findByRole('link', { name: question.question })
  await user.click(link)
  await user.click(await screen.findByText('Memorisation map'))
  await user.type(screen.getByLabelText('Theme'), 'Opening')
  await user.type(screen.getByLabelText('Aayah range'), '2:6')
  await user.click(screen.getByRole('button', { name: 'Save section' }))
  const map = screen.getByRole('list', { name: 'Map sections' })
  const section = await within(map).findByRole('button', { name: '2:6' })
  await user.click(
    screen.getByRole('button', { name: 'Open original Mushaf page' }),
  )
  const confirmed = screen.getByRole('button', { name: 'Open passage 2:6' })
  expect(confirmed).toBeDisabled()

  await user.click(section)
  pending.resolve(new HttpResponse(null, { status: 404 }))
  await user.click(
    screen.getByRole('button', { name: 'Return to library results' }),
  )
  await user.click(link)

  expect(
    await screen.findByRole('button', { name: 'Open passage 2:6' }),
  ).toBeEnabled()
})

it('opens a map section in its original edition after switching to Foundation', async () => {
  onTestFinished(() => localStorage.clear())
  serveStudyEditions()
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
  )

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?page=3`,
  )

  await user.click(
    await screen.findByRole('link', { name: 'What is the first word?' }),
  )
  await user.click(screen.getByText('Memorisation map'))
  await user.type(screen.getByLabelText('Theme'), 'Opening')
  await user.type(screen.getByLabelText('Aayah range'), '2:6–7')
  await user.click(screen.getByRole('button', { name: 'Save section' }))
  await screen.findByText('Opening')
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'quran-com',
  )
  await screen.findByRole('region', { name: 'Mushaf page 4' })

  await user.click(
    screen.getByRole('button', { name: '2:6–7 · QUL 1421H · Page 3' }),
  )

  const page = await screen.findByRole('region', { name: 'Mushaf page 3' })
  expect(within(page).getByRole('button', { name: 'إِنَّ' })).toHaveFocus()
})
