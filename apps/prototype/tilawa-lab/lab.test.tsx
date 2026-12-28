import { Review } from './review'
import { Compare } from './compare'
import { buildTake } from './take.test-data'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect, vi, onTestFinished } from 'vitest'
import TilawaLab from './lab'

it('limits the last aayah to the selected range', async () => {
  const user = userEvent.setup()
  render(<TilawaLab />)

  await user.selectOptions(screen.getByLabelText('Surah'), '113')
  await user.selectOptions(screen.getByLabelText('From'), '4')

  expect(screen.getAllByRole('option', { name: '5' })).toHaveLength(2)
  expect(screen.getByLabelText('To')).toHaveValue('5')
  expect(screen.getAllByRole('option', { name: '3' })).toHaveLength(1)
})

it('hides the passage selectors in free recitation', async () => {
  const user = userEvent.setup()
  render(<TilawaLab />)

  await user.click(screen.getByRole('button', { name: 'Free recitation' }))

  expect(screen.queryByLabelText('Surah')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('From')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('To')).not.toBeInTheDocument()
})

it('shows one flag, one false alarm and two missed mistakes for the selected passage only', async () => {
  const user = userEvent.setup()
  const flagged = buildTake({
    decisions: { omission: 'False alarm' },
    missed: [
      { id: 'a', verse: '112:1', time: 1000 },
      { id: 'b', verse: '112:4', time: 9000 },
    ],
  })
  const free = buildTake({ id: 2, passage: null, flags: [] })

  render(<Compare takes={[free, flagged]} open={() => {}} remove={() => {}} />)

  await user.selectOptions(
    screen.getByLabelText('Passage'),
    'Al-Ikhlas 112:1–4',
  )

  expect(
    screen.getByRole('button', { name: /Take 01 00:11 1 flag/ }),
  ).toBeVisible()
  expect(screen.getByText('1 false alarm · 2 missed')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: /Take 02/ }),
  ).not.toBeInTheDocument()
})

it('shows the remaining free take when the filtered passage is removed', async () => {
  const user = userEvent.setup()
  const free = buildTake({ id: 2, passage: null, flags: [] })
  const { rerender } = render(
    <Compare takes={[free, buildTake()]} open={() => {}} remove={() => {}} />,
  )

  await user.selectOptions(
    screen.getByLabelText('Passage'),
    'Al-Ikhlas 112:1–4',
  )
  rerender(<Compare takes={[free]} open={() => {}} remove={() => {}} />)

  expect(screen.getByRole('button', { name: /Take 01/ })).toBeVisible()
  expect(screen.getByLabelText('Passage')).toHaveValue('')
})

it('focuses the missed aayah selector and returns to Mark missed mistake on cancellation', async () => {
  const user = userEvent.setup()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  onTestFinished(() => {
    vi.restoreAllMocks()
  })
  render(<Review take={buildTake()} name="Take 01" save={() => {}} />)

  await user.click(screen.getByRole('button', { name: 'Mark missed mistake' }))

  expect(screen.getByLabelText('Missed at')).toHaveFocus()

  await user.click(screen.getByRole('button', { name: 'Cancel' }))

  expect(
    screen.getByRole('button', { name: 'Mark missed mistake' }),
  ).toHaveFocus()
})
