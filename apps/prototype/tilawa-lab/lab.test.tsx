import type { PositionEvent } from '@tilawa/core'
import type { ReviewEdit } from './takes'
import { getObservation } from '../src/features/recitation/recall'
import { Review } from './review'
import { Compare } from './compare'
import { buildTake } from './take.test-data'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect, vi, onTestFinished } from 'vitest'
import { useState } from 'react'
import TilawaLab from './lab'

it('opens with a quiet page and lets the reader choose page 121 instead of a passage', async () => {
  const user = userEvent.setup()
  render(<TilawaLab />)

  expect(
    screen.getByRole('button', { name: /Al-Ikhlas.*Page 604/ }),
  ).toBeVisible()
  expect(screen.queryByLabelText('Surah')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Prepare offline' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: /Al-Ikhlas/ }))
  await user.click(screen.getByRole('button', { name: 'Page' }))
  const page = screen.getByLabelText('Page number')
  await user.clear(page)
  await user.type(page, '121')
  await user.click(screen.getByRole('button', { name: 'Done' }))

  expect(
    screen.getByRole('button', { name: /Al-Ma’idah.*Page 121/ }),
  ).toBeVisible()
  expect(screen.queryByLabelText('Page number')).not.toBeInTheDocument()
})

it('rejects a backwards range and displays the chosen page range before recording', async () => {
  const user = userEvent.setup()
  render(<TilawaLab />)

  await user.click(screen.getByRole('button', { name: /Al-Ikhlas/ }))
  await user.click(screen.getByRole('button', { name: 'Page' }))
  const page = screen.getByLabelText('Page number')
  await user.clear(page)
  await user.type(page, '121')
  const end = screen.getByLabelText('Through page')
  await user.type(end, '120')

  expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled()

  await user.clear(end)
  await user.type(end, '122')
  await user.click(screen.getByRole('button', { name: 'Done' }))

  expect(
    screen.getByRole('button', { name: /Al-Ma’idah.*Pages 121–122/ }),
  ).toBeVisible()
})

it('limits the last aayah to the selected range', async () => {
  const user = userEvent.setup()
  render(<TilawaLab />)

  await user.click(screen.getByRole('button', { name: /Al-Ikhlas/ }))
  await user.selectOptions(screen.getByLabelText('Surah'), '113')
  await user.selectOptions(screen.getByLabelText('From'), '4')

  expect(screen.getAllByRole('option', { name: '5' })).toHaveLength(2)
  expect(screen.getByLabelText('To')).toHaveValue('5')
  expect(screen.getAllByRole('option', { name: '3' })).toHaveLength(1)
})

it('hides the passage selectors in free recitation', async () => {
  const user = userEvent.setup()
  render(<TilawaLab />)

  await user.click(screen.getByRole('button', { name: /Al-Ikhlas/ }))
  await user.click(screen.getByRole('button', { name: 'Free recitation' }))

  expect(screen.queryByLabelText('Surah')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('From')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('To')).not.toBeInTheDocument()
})

it('distinguishes an unchecked page recording from one checked with zero flags', () => {
  const unchecked = buildTake({
    id: 2,
    checked: false,
    matched: false,
    flags: [],
    page: 121,
    endPage: 122,
  })
  const checked = buildTake({ flags: [] })

  render(
    <Compare takes={[unchecked, checked]} open={() => {}} remove={() => {}} />,
  )

  expect(
    screen.getByRole('button', { name: /Take 02 .*Not checked/ }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: /Take 01 .*0 flags/ }),
  ).toBeVisible()
  expect(screen.getByText('Pages 121–122', { selector: 'p' })).toBeVisible()
  expect(screen.getAllByText(/0 agreed/)).toHaveLength(1)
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

function ReviewTake() {
  const [take, save] = useState(() => buildTake())

  return <Review take={take} name="Take 01" save={save} />
}

function renderTake(view = <ReviewTake />) {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  onTestFinished(() => {
    vi.restoreAllMocks()
  })

  render(view)

  return userEvent.setup()
}

it('marks a missed mistake directly on aayah 112:3 and clears it on a second tap', async () => {
  const user = renderTake()
  const aayah = screen.getByRole('button', { name: 'Mark aayah 112:3' })

  await user.click(aayah)

  expect(aayah).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText('Missed mistake · 112:3')).toBeVisible()
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()

  await user.click(aayah)

  expect(aayah).toHaveAttribute('aria-pressed', 'false')
  expect(screen.queryByText('Missed mistake · 112:3')).not.toBeInTheDocument()
})

it('leaves no missed mistake after two taps before the first save completes', async () => {
  const take = buildTake()
  const save = vi.fn<(edit: ReviewEdit) => void>()
  const user = renderTake(<Review take={take} name="Take 01" save={save} />)
  const aayah = screen.getByRole('button', { name: 'Mark aayah 112:3' })

  await user.dblClick(aayah)
  const result = save.mock.calls.reduce(
    (current, [edit]) => edit(current),
    take,
  )

  expect(save).toHaveBeenCalledTimes(2)
  expect(result.missed).toEqual([])
})

it('marks the dammah on the first letter of قُلْ and returns focus to that word', async () => {
  const user = renderTake()
  const word = screen.getByRole('button', { name: /قُلْ/ })

  await user.click(word)
  await user.click(screen.getByRole('button', { name: 'قُ Dammah · letter 1' }))

  expect(
    screen.getByText(/Missed mistake · 112:1 · قُلْ · Dammah · letter 1/),
  ).toBeVisible()
  expect(word).toHaveFocus()
  expect(
    screen.queryByRole('button', { name: 'قُ Dammah · letter 1' }),
  ).not.toBeInTheDocument()
})

it('uses only a locked observation for the current word', () => {
  const word = { surah: 112, ayah: 3, word: 2 }
  const event: PositionEvent = {
    type: 'position',
    v: 1,
    timeMs: 4100,
    referenceVersion: 'ref-v6-45',
    expected: { ...word, word: 1 },
    state: 'locked',
    observed: [
      {
        word,
        span: { start: word, end: word },
        confidence: 1,
        cost: 0,
        per: 0,
      },
    ],
  }

  expect(getObservation(event)).toEqual(word)
  expect(getObservation({ ...event, state: 'ambiguous' })).toBeUndefined()
})
