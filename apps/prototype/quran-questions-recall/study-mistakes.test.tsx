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

async function startLogging() {
  const reader = renderReader()
  const word = await screen.findByRole('button', { name: /بِسۡمِ/ })
  await openStudyTool(reader.user, 'Mistake history')
  await reader.user.click(
    await screen.findByRole('button', { name: 'Log mistakes' }),
  )

  return { ...reader, word }
}

it('shows the selected word and page without the default edition in the mistake sheet', async () => {
  const { user, word } = await startLogging()

  await user.click(word)

  const sheet = screen.getByRole('dialog', { name: 'Log mistake' })

  expect(within(sheet).getByText('1:1:1')).toBeVisible()
  expect(within(sheet).getByText('Page 1')).toBeVisible()
  expect(sheet).not.toHaveTextContent('QUL 1405H')
  expect(within(sheet).getByText('بِسۡمِ')).toBeVisible()
  expect(within(sheet).getByRole('heading')).toHaveFocus()
  expect(
    within(sheet).getByRole('button', { name: 'Save mistake' }),
  ).toBeVisible()
})

it('returns focus to the new date after choosing a day across a month boundary', async () => {
  vi.setSystemTime(new Date(2027, 0, 1, 0, 15))
  onTestFinished(() => {
    vi.useRealTimers()
  })

  const { user, word } = await startLogging()
  await user.click(word)

  await user.click(button('Date 1 Jan 2027'))

  const calendar = within(screen.getByRole('dialog', { name: 'Choose date' }))
  expect(
    calendar.getByRole('button', {
      name: /Today, Friday, 1 January 2027, selected/,
    }),
  ).toHaveFocus()

  await user.keyboard('{ArrowLeft}')

  expect(
    calendar.getByRole('button', { name: /31 December 2026/ }),
  ).toHaveFocus()

  await user.keyboard('{Enter}')

  expect(button('Date 31 Dec 2026')).toHaveFocus()
  expect(screen.queryByRole('dialog', { name: 'Choose date' })).toBeNull()
})

it('shows the dated entries and optional note when the reader expands a forgotten word after reload', async () => {
  vi.setSystemTime(new Date(2026, 11, 31, 12))
  onTestFinished(() => {
    vi.useRealTimers()
  })

  const { user, unmount, word } = await startLogging()
  const explanation = 'Skipped the opening'

  await user.click(word)
  await user.click(screen.getByRole('radio', { name: 'Forgotten word' }))
  await user.click(button('Date 31 Dec 2026'))
  await user.click(screen.getByRole('button', { name: /20 December 2026/ }))

  expect(screen.queryByRole('textbox', { name: /Explanation/ })).toBeNull()

  await user.click(button('Add a note'))
  await user.type(screen.getByLabelText(/Explanation/), explanation)
  await user.click(button('Save mistake'))

  expect(word).toHaveFocus()

  await user.click(word)
  await user.click(screen.getByRole('radio', { name: 'Forgotten word' }))
  await user.click(button('Date 31 Dec 2026'))
  await user.click(screen.getByRole('button', { name: /21 December 2026/ }))
  await user.click(button('Save mistake'))
  unmount()

  const reopened = renderReader()
  await openStudyTool(reopened.user, 'Mistake history')

  const history = await screen.findByRole('region', {
    name: /Forgotten word.*1:1:1/,
  })

  const group = within(history).getByRole('button', {
    name: /Forgotten word.*1:1:1/,
    expanded: false,
  })

  expect(history).toHaveTextContent('2 occurrences')
  expect(
    within(history).queryByRole('button', { name: /Open word/ }),
  ).toBeNull()
  expect(screen.queryByRole('table', { name: 'Mistakes by date' })).toBeNull()

  await reopened.user.click(button('Daily counts'))

  const table = screen.getByRole('table', { name: 'Mistakes by date' })
  expect(
    within(table).getByRole('row', { name: '20 Dec 2026 1' }),
  ).toBeVisible()
  expect(
    within(table).getByRole('row', { name: '21 Dec 2026 1' }),
  ).toBeVisible()

  await reopened.user.click(button('Daily counts'))

  expect(screen.queryByRole('table', { name: 'Mistakes by date' })).toBeNull()

  await reopened.user.click(group)

  expect(within(history).getByText(explanation)).toBeVisible()
  expect(button('Mark resolved')).toHaveAccessibleDescription(
    'Keeps both dates',
  )
  expect(
    within(history).getByRole('button', { name: /Open word.*20 Dec 2026/ }),
  ).toHaveTextContent('20 Dec 2026')
  expect(
    within(history).getByRole('button', { name: /Open word.*21 Dec 2026/ }),
  ).toHaveTextContent('21 Dec 2026')

  await reopened.user.click(
    within(history).getByRole('button', { expanded: true }),
  )

  expect(within(history).queryByText(explanation)).toBeNull()
})

it('lists same-day entries newest first and returns focus to the first saved entry', async () => {
  vi.setSystemTime(new Date(2026, 11, 21, 12))
  onTestFinished(() => {
    vi.useRealTimers()
  })

  const { user, word } = await startLogging()

  for (const note of ['Opening', 'Repeat']) {
    await user.click(word)
    await user.click(screen.getByRole('radio', { name: 'Vowel error' }))
    await user.click(button('Add a note'))
    await user.type(screen.getByLabelText(/Explanation/), note)
    await user.click(button('Save mistake'))
  }

  await user.click(button('Done logging'))
  await user.click(screen.getByRole('button', { name: /Vowel error/ }))

  const entries = screen.getAllByRole('button', {
    name: /Open word.*21 Dec 2026/,
  })
  expect(entries).toHaveLength(2)
  expect(entries[0]).toHaveTextContent(/Second entry.*Repeat/)
  expect(entries[0]).toHaveAccessibleName(/21 Dec 2026 Second entry Repeat/)
  expect(entries[1]).toHaveTextContent(/First entry.*Opening/)

  const original = screen.getByRole('button', {
    name: /Open word.*First entry/,
  })

  await user.click(original)
  await user.click(button('Return to Mistake history 21 Dec 2026'))

  expect(original).toHaveFocus()
})

it('confirms a saved mistake at the word and clears that confirmation on Cancel', async () => {
  const { user, word } = await startLogging()

  await user.click(word)
  await user.click(screen.getByRole('radio', { name: 'Wrong wording' }))
  await user.click(button('Save mistake'))

  expect(screen.getByRole('status')).toHaveTextContent('Saved on this device')
  expect(word).toHaveFocus()

  await user.click(word)
  await user.click(button('Cancel'))

  expect(screen.getByRole('status')).toHaveTextContent('Select a word')
  expect(screen.queryByText('Saved on this device')).toBeNull()
})

it('confirms a one-off save and keeps normal word actions available', async () => {
  const { user } = renderReader()
  const word = await screen.findByRole('button', { name: /بِسۡمِ/ })
  await user.click(word)
  await user.click(button('More actions'))
  await user.click(button('Log mistake'))
  await user.click(screen.getByRole('radio', { name: 'Vowel error' }))

  await user.click(button('Save mistake'))

  expect(screen.getByRole('status')).toHaveTextContent('Saved on this device')
  expect(word).toHaveFocus()
  expect(screen.queryByRole('button', { name: 'Done logging' })).toBeNull()

  await user.click(word)

  expect(screen.getByRole('group', { name: 'Word actions' })).toBeVisible()
})

it('restores normal word actions after logging ends with a cancelled entry', async () => {
  const { user, word } = await startLogging()

  expect(button('Done logging')).toHaveFocus()
  expect(
    screen.queryByRole('complementary', { name: 'Mistake history' }),
  ).toBeNull()

  await user.click(word)
  await user.click(screen.getByRole('radio', { name: 'Wrong wording' }))
  await user.click(button('Cancel'))
  await user.click(button('Done logging'))

  expect(screen.getByRole('heading', { name: 'Mistake history' })).toHaveFocus()
  expect(screen.getByText('No mistakes saved in this browser.')).toBeVisible()
  expect(screen.getByText('Choose a word on the page to start.')).toBeVisible()
  expect(button('Log mistakes')).toBeVisible()

  await user.click(button('Close tools'))
  await user.click(word)

  expect(screen.getByRole('group', { name: 'Word actions' })).toBeVisible()
})

it('counts a retried mistake once after resolving and reopening it', async () => {
  const { user, word } = await startLogging()
  const write = Storage.prototype.setItem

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
  await user.click(button('Done logging'))
  await user.click(
    screen.getByRole('button', { name: /Wrong wording/, expanded: false }),
  )
  expect(screen.getByText('Keeps this entry')).toBeVisible()
  await user.click(button('Mark resolved'))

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
        new Uint8Array(readFileSync('public/qul-1405h/p1.woff2')).buffer,
      ),
    ),
    http.get(getQulAssetUrl('p1.json'), () =>
      HttpResponse.text(readFileSync('public/qul-1405h/p1.json', 'utf8')),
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
  await user.click(button('Done logging'))

  const history = screen.getByRole('region', { name: /Vowel error.*1:3:2/ })
  await user.click(within(history).getByRole('button', { expanded: false }))

  const entry = within(history).getByRole('button', {
    name: /^Open word · Page 1 · 1:3:2/,
  })

  expect(within(history).getByText('1 occurrence')).toBeVisible()

  await user.click(button('Daily counts'))

  expect(screen.getByRole('cell', { name: '2' })).toBeVisible()

  await user.click(button('Daily counts'))
  await user.click(entry)

  expect(second).toHaveFocus()
  const record = screen.getByRole('group', { name: 'Recorded mistake' })
  expect(within(record).getByText('Page 1 · 1:3:2')).toBeVisible()
  expect(second).toHaveAttribute('aria-pressed', 'true')
  expect(first).toHaveAttribute('aria-pressed', 'false')

  await user.click(
    screen.getByRole('button', { name: /Return to Mistake history/ }),
  )

  expect(entry).toHaveFocus()
})

it('keeps the draft ready for retry and restores word focus on Cancel after a save error', async () => {
  const { user, word } = await startLogging()
  const explanation = 'Check this vowel'

  await user.click(word)
  await user.click(screen.getByRole('radio', { name: 'Vowel error' }))
  await user.click(button('Add a note'))
  await user.type(screen.getByLabelText(/Explanation/), explanation)

  const storage = vi
    .spyOn(Storage.prototype, 'getItem')
    .mockImplementationOnce(() => {
      throw new Error('Storage blocked')
    })
  onTestFinished(() => storage.mockRestore())

  await user.click(button('Save mistake'))

  expect(screen.getByRole('alert')).toBeVisible()
  expect(button('Save mistake')).toHaveFocus()
  expect(screen.getByRole('radio', { name: 'Vowel error' })).toBeChecked()
  expect(screen.getByLabelText(/Explanation/)).toHaveValue(explanation)

  await user.click(button('Cancel'))

  expect(word).toHaveFocus()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
