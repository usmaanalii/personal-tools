import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '@prototype/src/test-server'
import { getQulAssetUrl } from '@prototype/src/features/mushaf/mushaf.test-data'
import type { Observation } from '../study-mistakes'
import { editionPages, serveStudyEditions } from '../test-utils/study-editions'
import {
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'

async function openHistoryAfterEditionChange(
  savedEdition: Observation['edition'] = 'foundation-1441h',
) {
  serveStudyEditions()
  onTestFinished(() => localStorage.clear())
  const path = `${import.meta.env.BASE_URL}quran-questions-recall/`
  const fromQul = savedEdition === 'qul-1405h'
  const { user, unmount } = renderQuranQuestionsRecallPage(
    `${path}?page=${fromQul ? 3 : 4}`,
    savedEdition,
  )

  const word = await screen.findByRole('button', { name: 'ٱلَّذِينَ' })
  await openStudyTool(user, 'Mistake history')
  await user.click(await screen.findByRole('button', { name: 'Log mistakes' }))
  await user.click(word)
  await user.click(screen.getByRole('radio', { name: 'Forgotten word' }))
  await user.clear(screen.getByLabelText('Date'))
  await user.type(screen.getByLabelText('Date'), '2026-12-21')
  await user.click(screen.getByRole('button', { name: 'Save mistake' }))
  unmount()

  const page = fromQul ? 4 : 3
  const reopened = renderQuranQuestionsRecallPage(
    `${path}?page=${page}`,
    fromQul ? 'foundation-1441h' : 'qul-1405h',
  )

  await screen.findByRole('region', { name: `Page ${page}` })
  await openStudyTool(reopened.user, 'Mistake history')
  await reopened.user.click(
    await screen.findByRole('button', { name: /Forgotten word.*2:6:2/ }),
  )

  const entry = screen.getByRole('button', { name: /Open word.*21 Dec 2026/ })

  return { user: reopened.user, entry }
}

it('shows the recorded edition, word, type and date after the reader changes edition', async () => {
  const { user, entry } = await openHistoryAfterEditionChange()

  await user.click(entry)

  const page = await screen.findByRole('region', { name: 'Page 4' })
  const record = within(screen.getByRole('group', { name: 'Recorded mistake' }))

  expect(
    within(page).getByRole('button', { name: 'ٱلَّذِينَ', pressed: true }),
  ).toHaveFocus()
  expect(
    record.getByText('Quran Foundation 1441H · Page 4 · 2:6:2'),
  ).toBeVisible()
  expect(record.getByText('21 Dec 2026')).toBeVisible()
  expect(record.getByText('Forgotten word')).toBeVisible()

  await user.click(
    screen.getByRole('button', {
      name: 'Return to Mistake history 21 Dec 2026',
    }),
  )

  expect(entry).toHaveFocus()
})

it('shows Page notes when switching away from a recorded mistake', async () => {
  const { user, entry } = await openHistoryAfterEditionChange()
  await user.click(entry)
  await screen.findByRole('group', { name: 'Recorded mistake' })

  await openStudyTool(user, 'Page notes')

  expect(
    await screen.findByRole('complementary', { name: 'Page notes' }),
  ).toBeVisible()
  expect(screen.queryByRole('group', { name: 'Recorded mistake' })).toBeNull()
})

it('keeps the dated entry available for retry when the recorded page fails to load', async () => {
  const { user, entry } = await openHistoryAfterEditionChange()
  server.use(
    http.get(`${editionPages}/4`, () => HttpResponse.error(), { once: true }),
  )

  await user.click(entry)

  const row = screen.getByRole('listitem', { name: '21 Dec 2026' })
  expect(await within(row).findByRole('alert')).toHaveTextContent(
    /Couldn’t open page 4/,
  )
  expect(entry).toHaveAccessibleName(/Retry.*21 Dec 2026/)
  expect(entry).toHaveFocus()
  expect(screen.queryByRole('group', { name: 'Recorded mistake' })).toBeNull()

  await user.click(entry)

  expect(await screen.findByRole('region', { name: 'Page 4' })).toBeVisible()
  expect(screen.getByRole('group', { name: 'Recorded mistake' })).toBeVisible()
})

it('shows Retry on the saved date and opens the exact QUL word on retry', async () => {
  const { user, entry } = await openHistoryAfterEditionChange('qul-1405h')
  server.use(
    http.get(getQulAssetUrl('p3.json'), () => HttpResponse.error(), {
      once: true,
    }),
  )

  await user.click(entry)

  const row = screen.getByRole('listitem', { name: '21 Dec 2026' })
  expect(await within(row).findByRole('alert')).toHaveTextContent(
    /Couldn’t open page 3/,
  )
  expect(entry).toHaveAccessibleName(/Retry.*21 Dec 2026/)

  await user.click(entry)

  const page = await screen.findByRole('region', { name: 'Page 3' })
  expect(
    within(page).getByRole('button', { name: 'ٱلَّذِينَ', pressed: true }),
  ).toHaveFocus()
})

it('cancels a pending page request when the reader closes mistake history', async () => {
  const { user, entry } = await openHistoryAfterEditionChange()
  const started = Promise.withResolvers<AbortSignal>()
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(HttpResponse.error()))
  server.use(
    http.get(`${editionPages}/4`, ({ request }) => {
      started.resolve(request.signal)

      return pending.promise
    }),
  )

  await user.click(entry)
  const signal = await started.promise
  await user.click(screen.getByRole('button', { name: 'Close tools' }))

  expect(signal.aborted).toBe(true)
  expect(screen.getByRole('region', { name: 'Page 3' })).toBeVisible()
})

it('keeps the date and retry action visible after a collapse attempt during loading', async () => {
  const { user, entry } = await openHistoryAfterEditionChange()
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(HttpResponse.error()))
  server.use(http.get(`${editionPages}/4`, () => pending.promise))

  const group = screen.getByRole('button', { name: /Forgotten word.*2:6:2/ })

  await user.click(entry)
  await user.click(group)
  pending.resolve(HttpResponse.error())

  expect(await screen.findByRole('alert')).toHaveTextContent(
    /Couldn’t open page 4/,
  )
  expect(entry).toHaveAccessibleName(/Retry.*21 Dec 2026/)
  expect(entry).toBeVisible()
  expect(group).toBeEnabled()
})

it('keeps focus on the page menu when a delayed mistake lookup fails', async () => {
  const { user, entry } = await openHistoryAfterEditionChange()
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(HttpResponse.error()))
  server.use(http.get(`${editionPages}/4`, () => pending.promise))

  await user.click(entry)

  expect(entry).toBeVisible()
  const row = screen.getByRole('listitem', { name: '21 Dec 2026' })
  expect(within(row).getByRole('status')).toHaveTextContent('Opening page')

  const menu = screen.getByRole('button', { name: 'Page menu' })
  menu.focus()
  pending.resolve(HttpResponse.error())

  expect(await screen.findByRole('alert')).toHaveTextContent(
    /Couldn’t open page 4/,
  )
  expect(menu).toHaveFocus()
})

it('shows a failed resolution in its group and keeps the dates available on retry', async () => {
  const { user, entry } = await openHistoryAfterEditionChange()
  const group = screen.getByRole('region', { name: /Forgotten word/ })
  const storage = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementationOnce(() => {
      throw new Error('Storage full')
    })

  onTestFinished(() => storage.mockRestore())

  await user.click(screen.getByRole('button', { name: 'Mark resolved' }))

  expect(within(group).getByRole('alert')).toHaveTextContent(
    'Couldn’t mark this mistake as resolved.',
  )
  expect(entry).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Mark resolved' }))

  expect(within(group).queryByRole('alert')).toBeNull()
  expect(screen.getByRole('button', { name: 'Reopen' })).toBeVisible()
  expect(entry).toBeVisible()
})
