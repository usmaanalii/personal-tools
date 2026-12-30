import { readFileSync } from 'node:fs'
import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import {
  questions,
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'

function renderReader() {
  mockPageFontAndGetRegistry()
  onTestFinished(() => localStorage.clear())
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, () => HttpResponse.json([])),
  )

  return renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )
}

function button(name: string) {
  return screen.getByRole('button', { name })
}

it('shows both dates and the explanation when the reader reopens a forgotten word', async () => {
  const { user, unmount } = renderReader()
  const word = await screen.findByRole('button', { name: /بِسۡمِ/ })
  const explanation = 'Skipped the opening'

  await openStudyTool(user, 'Mistake history')
  await user.click(button('Log mistakes'))
  await user.click(word)
  await user.click(screen.getByRole('radio', { name: 'Forgotten word' }))
  await user.clear(screen.getByLabelText('Date'))
  await user.type(screen.getByLabelText('Date'), '2026-12-20')
  await user.type(screen.getByLabelText(/Explanation/), explanation)
  await user.click(button('Save mistake'))

  expect(screen.getByText(explanation)).toBeVisible()

  await user.click(word)
  await user.click(screen.getByRole('radio', { name: 'Forgotten word' }))
  await user.clear(screen.getByLabelText('Date'))
  await user.type(screen.getByLabelText('Date'), '2026-12-21')
  await user.click(button('Save mistake'))
  unmount()
  const reopened = renderReader()
  await openStudyTool(reopened.user, 'Mistake history')

  const history = await screen.findByRole('region', {
    name: /Forgotten word.*1:1:1/,
  })

  const table = screen.getByRole('table', { name: 'Mistakes by date' })

  expect(history).toHaveTextContent('2 occurrences')
  expect(within(history).getByText(explanation)).toBeVisible()
  expect(within(table).getByRole('row', { name: '2026-12-20 1' })).toBeVisible()
  expect(within(table).getByRole('row', { name: '2026-12-21 1' })).toBeVisible()
})

it('counts a retried mistake once after resolving and reopening it', async () => {
  const { user } = renderReader()
  const word = await screen.findByRole('button', { name: /بِسۡمِ/ })
  const write = Storage.prototype.setItem

  await openStudyTool(user, 'Mistake history')
  await user.click(button('Log mistakes'))
  await user.click(word)
  await user.click(screen.getByRole('radio', { name: 'Wrong wording' }))

  const storage = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementationOnce(function (this: Storage, key, value) {
      write.call(this, key, value)
      throw new Error('Confirmation interrupted')
    })
  onTestFinished(() => storage.mockRestore())

  await user.click(button('Save mistake'))

  expect(screen.getByRole('alert')).toHaveTextContent(/Could not save mistake/)

  await user.click(button('Save mistake'))
  await user.click(button('Resolve'))

  const history = screen.getByRole('region', { name: /Wrong wording/ })

  expect(history).toHaveTextContent('Resolved')

  await user.click(button('Reopen'))

  expect(history).toHaveTextContent('Open')
  expect(within(history).getByText('1 occurrence')).toBeVisible()
  expect(within(history).getAllByRole('listitem')).toHaveLength(1)
})

it('focuses the recorded occurrence of a repeated word and returns to its history entry', async () => {
  mockPageFontAndGetRegistry()
  onTestFinished(() => localStorage.clear())
  server.use(
    http.get(getQulAssetUrl('p1.woff2'), () =>
      HttpResponse.arrayBuffer(
        new Uint8Array(readFileSync('public/qul/p1.woff2')).buffer,
      ),
    ),
    http.get(getQulAssetUrl('p1.json'), () =>
      HttpResponse.text(readFileSync('public/qul/p1.json', 'utf8')),
    ),
    http.get(questions, () => HttpResponse.json([])),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )
  const words = await screen.findAllByRole('button', { name: /ٱلرَّحِيمِ/ })
  const first = words.at(0)
  const second = words.at(1)

  if (!first || !second) throw new Error('Expected two repeated words')

  await openStudyTool(user, 'Mistake history')
  await user.click(button('Log mistakes'))
  await user.click(second)
  await user.click(screen.getByRole('radio', { name: 'Vowel error' }))
  await user.click(button('Save mistake'))
  await user.click(first)
  await user.click(screen.getByRole('radio', { name: 'Vowel error' }))
  await user.click(button('Save mistake'))

  const history = screen.getByRole('region', { name: /Vowel error.*1:3:2/ })
  const entry = within(history).getByRole('button', {
    name: /^Open word · Page 1.*1:3:2/,
  })

  expect(within(history).getByText('1 occurrence')).toBeVisible()
  expect(screen.getByRole('cell', { name: '2' })).toBeVisible()

  await user.click(entry)

  expect(second).toHaveFocus()
  expect(second).toHaveAttribute('aria-pressed', 'true')
  expect(first).toHaveAttribute('aria-pressed', 'false')

  await user.click(button('Return to mistake history'))

  expect(entry).toHaveFocus()
})

it('keeps the explanation after a history error and returns focus to the word on Cancel', async () => {
  const { user } = renderReader()
  const word = await screen.findByRole('button', { name: /بِسۡمِ/ })
  const explanation = 'Check this vowel'

  await openStudyTool(user, 'Mistake history')
  await user.click(button('Log mistakes'))
  await user.click(word)
  await user.click(screen.getByRole('radio', { name: 'Vowel error' }))
  await user.type(screen.getByLabelText(/Explanation/), explanation)

  const storage = vi
    .spyOn(Storage.prototype, 'getItem')
    .mockImplementationOnce(() => {
      throw new Error('Storage blocked')
    })
  onTestFinished(() => storage.mockRestore())

  await user.click(button('Save mistake'))

  expect(screen.getByRole('alert')).toBeVisible()
  expect(screen.getByLabelText(/Explanation/)).toHaveValue(explanation)

  await user.click(button('Cancel'))

  expect(word).toHaveFocus()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
