import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { RecitationBook } from './recitation-book'
import { RecognitionLab } from './recognition-lab'

it('asks for a screenshot matching the reference page without naming the edition', () => {
  render(<RecognitionLab />)

  expect(screen.getByText(/match the reference page/i)).toBeVisible()
  expect(screen.queryByText(/QUL|1405H|Mushaf/i)).not.toBeInTheDocument()
})

it('labels the return button Today on the review screen', () => {
  render(<RecitationBook initialView="Review marks" />)

  const back = screen.getByRole('button', { name: 'Back to Today' })

  expect(back).toHaveTextContent(/^Today$/)
  expect(back.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
})

it('opens the weekly calendar on page 291 with separate overdue and due recitations', () => {
  render(<RecitationBook />)

  const calendar = screen.getByRole('table', { name: 'Weekly recitations' })
  const row = within(calendar).getByRole('row', { name: /291/ })

  expect(
    within(row).getByRole('button', { name: 'Page 291', pressed: true }),
  ).toBeVisible()
  expect(within(row).getByText('Read', { exact: true })).toBeInTheDocument()
  expect(
    within(row).getByRole('button', { name: /23 December.*overdue/i }),
  ).toBeVisible()
  expect(
    within(row).getByRole('button', { name: /24 December.*due today/i }),
  ).toBeVisible()
})

it('offers the next page without sample previews in the signed-out book', () => {
  render(<RecitationBook />)

  expect(screen.getByRole('button', { name: 'New page 292' })).toBeVisible()
  expect(screen.queryByText('Sample previews')).not.toBeInTheDocument()
  expect(screen.queryByText('Past mistakes')).not.toBeInTheDocument()
  expect(screen.queryByText(/Partial passage/)).not.toBeInTheDocument()
})

it('keeps the selected page when switching between the calendar, stage columns and mistake history', async () => {
  const user = userEvent.setup()
  render(<RecitationBook />)
  await user.click(screen.getByRole('button', { name: 'Page 290' }))

  await user.click(screen.getByRole('button', { name: 'Progression' }))

  const progression = screen.getByRole('table', { name: 'Page progression' })
  expect(
    within(progression).getByRole('columnheader', { name: '1–9' }),
  ).toBeVisible()
  expect(
    within(progression).getByRole('button', {
      name: 'Page 290',
      pressed: true,
    }),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Mistake history' }))

  expect(screen.getByText('No mistakes recorded for page 290.')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Today' }))

  expect(
    screen.getByRole('button', { name: 'Page 290', pressed: true }),
  ).toBeVisible()
})

it('lists aayahs 17:67 through 17:75 when reviewing page 289', async () => {
  const user = userEvent.setup()
  render(<RecitationBook />)
  const due = screen.getByRole('button', {
    name: 'Page 289, 24 December: Due today',
  })

  await user.click(due)

  const review = screen.getByRole('table', {
    name: 'Recitation mistakes by aayah',
  })
  expect(
    within(review)
      .getAllByRole('rowheader')
      .map((header) => header.textContent),
  ).toEqual(Array.from({ length: 9 }, (_, index) => `17:${67 + index}`))
})

it('records the edited marks on retry and returns focus to the completed reading', async () => {
  const user = userEvent.setup()
  const save = vi
    .fn<() => Promise<void>>()
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce(undefined)
  render(<RecitationBook save={save} />)
  const due = screen.getByRole('button', {
    name: /page 291, 24 December.*due today/i,
  })
  await user.click(due)
  expect(screen.getByRole('heading', { name: 'Review marks' })).toHaveFocus()
  const events = screen.getByRole('textbox', {
    name: 'Mistakes for aayah 17:91',
  })
  await user.clear(events)
  await user.type(events, '2')

  await user.click(screen.getByRole('button', { name: 'Confirm review' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not save')
  expect(events).toHaveValue('2')

  await user.click(screen.getByRole('button', { name: 'Retry save' }))

  expect(await screen.findByText('Recitation recorded.')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Back to Today' }))
  expect(
    screen.getByRole('button', { name: /page 291, 24 December.*read/i }),
  ).toHaveFocus()
  expect(
    screen.getByRole('button', { name: /page 291, 23 December.*overdue/i }),
  ).toBeVisible()
})

it('starts page 291 in an empty book and returns to its selected calendar row', async () => {
  const user = userEvent.setup()
  render(<RecitationBook initialView="empty" />)

  await user.click(screen.getByRole('button', { name: 'New page' }))

  expect(screen.getByRole('heading', { name: 'New page' })).toHaveFocus()
  expect(screen.getByText('17:87–96')).toBeVisible()
  expect(screen.queryByText('QUL 1421H')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Start today' }))

  const row = screen.getByRole('button', { name: 'Page 291', pressed: true })
  expect(row).toHaveFocus()
  expect(
    within(screen.getByRole('table', { name: 'Weekly recitations' })).getByText(
      'Memorisation',
    ),
  ).toBeInTheDocument()
})

it('shows the date recited in salah and keeps the stage dates', async () => {
  const user = userEvent.setup()
  render(<RecitationBook />)
  await user.click(
    screen.getByRole('button', { name: /page 291, 24 December.*due today/i }),
  )
  const count = screen.getByRole('textbox', {
    name: 'Mistakes for aayah 17:91',
  })
  await user.type(count, '3')

  expect(screen.getByText('3 mistakes total')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Confirm review' }))
  await screen.findByText('Recitation recorded.')
  await user.click(screen.getByRole('button', { name: 'Back to Today' }))

  await user.click(screen.getByRole('button', { name: 'Mistake history' }))

  const history = screen.getByRole('table', {
    name: 'Mistakes by aayah and date',
  })
  expect(
    within(history).getByRole('columnheader', { name: 'Mistakes' }),
  ).toBeVisible()
  expect(
    within(history).getByRole('row', { name: /17:91 24 December 3/ }),
  ).toBeVisible()

  const practice = screen.getByRole('button', { name: 'Practice page 291' })

  expect(practice.querySelector('svg')).toBeVisible()
  expect(practice).toHaveTextContent('Practice page 291')

  await user.click(practice)

  expect(screen.getByRole('heading', { name: 'Practice' })).toHaveFocus()
  const log = screen.getByRole('button', { name: 'Recited in salah' })

  await user.click(log)
  await user.click(screen.getByRole('button', { name: 'Undo' }))

  expect(screen.getByRole('button', { name: 'Recited in salah' })).toBeEnabled()
  expect(screen.queryByText(/Finish before|repetition/i)).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Recited in salah' }))

  expect(screen.getByRole('status')).toHaveTextContent(
    'Recited in salah · 24 December',
  )

  await user.click(
    screen.getByRole('button', { name: 'Back to Mistake history' }),
  )
  expect(practice).toHaveFocus()
  expect(screen.getByText('Recited in salah · 24 December')).toBeVisible()
  expect(screen.queryByText('Practice due')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Progression' }))

  const row = within(screen.getByRole('row', { name: /^291 / }))

  expect(
    row
      .getAllByRole('cell')
      .slice(1)
      .map((cell) => cell.textContent),
  ).toEqual([
    '28 December',
    '4 January',
    '11 January',
    '18 January',
    '25 January',
    '1 February',
    '8 February',
    '16 February',
    '25 February',
  ])
})

it('keeps focus on the page menu when a sample review finishes saving', async () => {
  const pending = Promise.withResolvers<void>()
  const user = userEvent.setup()
  render(
    <RecitationBook initialView="Review marks" save={() => pending.promise} />,
  )

  await user.click(screen.getByRole('button', { name: 'Confirm review' }))
  const menu = screen.getByRole('button', { name: 'Page menu' })
  menu.focus()

  pending.resolve()

  expect(await screen.findByText('Recitation recorded.')).toBeVisible()
  expect(menu).toHaveFocus()
})

it('saves the review once when the reader confirms twice', async () => {
  const user = userEvent.setup()
  const pending = Promise.withResolvers<void>()
  const save = vi.fn(() => pending.promise)
  render(<RecitationBook save={save} />)
  await user.click(
    screen.getByRole('button', { name: /page 291, 24 December.*due today/i }),
  )
  const confirm = screen.getByRole('button', { name: 'Confirm review' })
  await user.click(confirm)

  expect(screen.getByRole('status')).toHaveTextContent('Saving review')
  await user.click(confirm)
  await user.click(screen.getByRole('button', { name: 'Back to Today' }))
  expect(save).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('heading', { name: 'Review marks' })).toBeVisible()

  pending.resolve()
  expect(await screen.findByText('Recitation recorded.')).toHaveFocus()
})

it('offers a preview for the recommended range and returns to the dated mistake history', async () => {
  const user = userEvent.setup()
  render(<RecitationBook initialView="Practice" />)

  expect(screen.getByRole('heading', { name: 'Practice' })).toBeVisible()
  expect(screen.getByText('17:89–96')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Preview passage 17:89–96' }),
  ).toBeEnabled()

  await user.click(
    screen.getByRole('button', { name: 'Back to Mistake history' }),
  )

  const history = screen.getByRole('table', {
    name: 'Mistakes by aayah and date',
  })
  expect(
    within(history).getByRole('row', { name: /17:92 24 December 2/ }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Practice page 291' }),
  ).toHaveFocus()
})

it('offers a preview of page 292 and returns focus to the add button on Back', async () => {
  const user = userEvent.setup()
  render(<RecitationBook />)
  const nextPage = screen.getByRole('button', { name: 'New page 292' })

  await user.click(nextPage)

  expect(screen.getByText('17:97–104')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Preview passage 17:97–104' }),
  ).toBeEnabled()

  await user.click(screen.getByRole('button', { name: 'Back to Today' }))

  expect(nextPage).toHaveFocus()
  expect(
    screen.getByRole('button', { name: 'Page 291', pressed: true }),
  ).toBeVisible()
})

it('shows when spaced review starts for a newly memorised page', async () => {
  const user = userEvent.setup()
  render(<RecitationBook initialView="New page" />)
  await user.click(screen.getByRole('button', { name: 'Start today' }))

  await user.click(screen.getByRole('button', { name: 'Progression' }))

  expect(
    screen.getByText('Start spaced review on 31 December (stage 1–1).'),
  ).toBeVisible()
  expect(
    screen.getByText('This follows six days of daily recitation.'),
  ).toBeVisible()
})

it('starts 1–1 with rest on 26 December and schedules the next reading on 27 December', () => {
  render(<RecitationBook />)

  const calendar = within(
    screen.getByRole('table', { name: 'Weekly recitations' }),
  )
  const page = within(calendar.getByRole('row', { name: /^289 / }))
  const days = page.getAllByRole('cell')

  expect(days[5]).toHaveAccessibleName('Stage 1–1 begins · Rest')
  expect(days[6]).toHaveAccessibleName('Scheduled')
})
