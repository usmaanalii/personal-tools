import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { assert, expect, it } from 'vitest'
import page42 from '../public/qul-1405h/p42.json'
import page290 from '../public/qul-1405h/p290.json'
import page291 from '../public/qul-1405h/p291.json'
import page292 from '../public/qul-1405h/p292.json'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
import { makePageOneResponse } from '../src/features/mushaf/quran-foundation.test-data'
import { server } from '../src/test-server'
import type { BookPage, Entry } from './enrolment'
import { countMarks, type CurrentMark } from './practice'
import {
  bookResponse,
  endpoint,
  openBook,
  setToday,
  setupPreviewFonts,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

function openResult(
  refs: CurrentMark['ref'][],
  overrides: Partial<Entry> = {},
  salah: BookPage['completions'][number]['salah'] = [],
) {
  const today = '2026-12-21'
  const marks = refs.map((ref): CurrentMark => ({ ref, kind: 'Mistake' }))
  const page = buildBookPage({
    page: 291,
    edition: 'qul-1405h',
    first_aayah: [17, 87],
    last_aayah: [17, 96],
    ...overrides,
    completions: [
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: countMarks(marks).mistakes,
        marks,
        salah,
      },
    ],
  })

  setToday(today)
  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.get(getQulAssetUrl('p291.json'), () => HttpResponse.json(page291)),
    http.get(getQulAssetUrl('p292.json'), () => HttpResponse.json(page292)),
  )

  return openBook()
}

it('shows a single mistake inline when reading results open', async () => {
  const { user } = openResult(['17:90:6'])

  await user.click(await screen.findByText('Reading results'))

  expect(await screen.findByText('تَفۡجُرَ', { selector: 'mark' })).toBeVisible()
  expect(screen.queryByText('Marked words')).toBeNull()
})

it('reveals the marked Arabic word in context and expands to the full aayah', async () => {
  const { user } = openResult(['17:90:6', '17:92:8', '17:95:5'])

  await user.click(await screen.findByText('Marked words'))

  expect(await screen.findByText('تَفۡجُرَ', { selector: 'mark' })).toBeVisible()
  expect(screen.getByText('لَنَا')).toBeVisible()
  expect(screen.queryByText('وَقَالُواْ')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: /Full aayah 90/ }))

  expect(screen.getByText('وَقَالُواْ')).toBeVisible()
  expect(screen.getByText('يَنۢبُوعًا')).toBeVisible()
})

it('opens the recommended range in the preview and leaves salah unrecorded', async () => {
  setupPreviewFonts()
  const { user } = openResult(['17:90:1', '17:92:8', '17:95:5'])
  server.use(http.get(getQulAssetUrl('p291.woff2'), () => HttpResponse.error()))

  const preview = await screen.findByRole('button', {
    name: 'Preview passage 17:89–96',
  })
  await user.click(preview)

  expect(await screen.findByRole('dialog', { name: '17:89–96' })).toBeVisible()

  await user.keyboard('{Escape}')

  expect(
    screen.getByRole('button', { name: /Recited in salah for 17:89–96/ }),
  ).toBeVisible()
  expect(preview).toHaveFocus()
})

it('suggests 17:89–96 for marks across the last three quarters of page 291', async () => {
  openResult(['17:90:1', '17:92:8', '17:95:5'])

  expect(
    await screen.findByText('Suggested for salah · 17:89–96'),
  ).toBeVisible()
  expect(
    screen.getByText('Quarters 2–4 · Marks on 17:90, 17:92, 17:95'),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: /Recited in salah for 17:89–96/ }),
  ).toBeVisible()
})

it('keeps the first and last quarters separate and flags both missing neighbours', async () => {
  openResult(['17:87:1', '17:87:4', '17:96:11'])

  expect(
    await screen.findByText('Suggested for salah · 17:87–89'),
  ).toBeVisible()
  expect(screen.getByText('Quarter 1 · Marks on 17:87')).toBeVisible()
  expect(
    screen.getByText('Previous aayah outside this assignment.'),
  ).toBeVisible()
  expect(screen.getByText('Suggested for salah · 17:94–96')).toBeVisible()
  expect(screen.getByText('Quarter 4 · Marks on 17:96')).toBeVisible()
  expect(
    screen.getByText('Following aayah outside this assignment.'),
  ).toBeVisible()
})

it('keeps Undo available for the saved second suggestion while editing its range', async () => {
  const { user } = openResult(['17:87:1', '17:87:4', '17:96:11'], {}, [
    {
      from_aayah: [17, 94],
      to_aayah: [17, 96],
      recited_date: '2026-12-21',
      recorded_at: '2026-12-21T11:00:00Z',
    },
  ])

  const undo = /Undo In salah for 17:94–96/
  expect(await screen.findByRole('button', { name: undo })).toBeVisible()
  const second = screen.getAllByText('Change passage')[1]
  assert.isDefined(second)
  await user.click(second)
  const first = screen.getAllByLabelText('First aayah')[1]
  assert.isDefined(first)

  await user.clear(first)
  await user.type(first, '17:95')

  expect(screen.getByRole('button', { name: undo })).toBeVisible()
  expect(
    screen.getByRole('button', { name: /Recited in salah for 17:95–96/ }),
  ).toBeVisible()
})

it('merges overlapping context for long aayaat without labelling the intervening quarter as marked', async () => {
  server.use(
    http.get(getQulAssetUrl('p42.json'), () => HttpResponse.json(page42)),
  )

  openResult(['2:253:1', '2:253:20', '2:255:6'], {
    page: 42,
    first_aayah: [2, 253],
    last_aayah: [2, 256],
  })

  expect(
    await screen.findByText('Suggested for salah · 2:253–256'),
  ).toBeVisible()
  expect(
    screen.getByText('Quarters 1 and 3 · Marks on 2:253, 2:255'),
  ).toBeVisible()
  expect(screen.getAllByText(/^Suggested for salah · /)).toHaveLength(1)
})

it('offers a half for adjacent middle quarters and includes the preceding aayah', async () => {
  openResult(['17:89:13', '17:91:4', '17:93:2'])

  expect(
    await screen.findByText('Suggested for salah · 17:88–94'),
  ).toBeVisible()
  expect(
    screen.getByText('Half page (quarters 2–3) · Marks on 17:89, 17:91, 17:93'),
  ).toBeVisible()
})

it('offers the full assignment for all four quarters, including its crossover', async () => {
  openResult(['17:88:3', '17:90:1', '17:93:2', '17:95:5'], {
    first_aayah: [17, 88],
    last_aayah: [17, 97],
  })

  expect(
    await screen.findByText('Suggested for salah · 17:88–97'),
  ).toBeVisible()
  expect(
    screen.getByText(
      'Full assignment (quarters 1–4) · Marks on 17:88, 17:90, 17:93, 17:95',
    ),
  ).toBeVisible()
  expect(
    screen.getByText('Previous aayah outside this assignment.'),
  ).toBeVisible()
})

it('joins practice across pages and stops at the final assigned aayah', async () => {
  openResult(['17:96:4', '17:97:1', '17:97:12'], { last_aayah: [17, 97] })

  expect(
    await screen.findByText('Suggested for salah · 17:94–97'),
  ).toBeVisible()
  expect(
    screen.getByText(
      'Page 291 quarter 4, page 292 quarter 1 · Marks on 17:96, 17:97',
    ),
  ).toBeVisible()
  expect(
    screen.getByText('Following aayah outside this assignment.'),
  ).toBeVisible()
  expect(
    screen.queryByText('Previous aayah outside this assignment.'),
  ).toBeNull()
})

it('keeps page 292 as the label and shows both the saved and suggested ranges on preview buttons', async () => {
  const today = '2026-12-21'
  const page = buildBookPage({
    page: 292,
    edition: 'qul-1405h',
    first_aayah: [17, 96],
    last_aayah: [17, 103],
    completions: [
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 3,
        salah: [
          {
            recited_date: today,
            from_aayah: [17, 96],
            to_aayah: [17, 97],
            recorded_at: '2026-12-21T13:01:00Z',
          },
        ],
      },
    ],
  })

  setToday(today)
  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.get(getQulAssetUrl('p291.json'), () => HttpResponse.json(page291)),
    http.get(getQulAssetUrl('p292.json'), () => HttpResponse.json(page292)),
  )

  openBook()

  const result = await screen.findByRole('article', {
    name: /Page 292 · 17:96–17:103/,
  })
  expect(result).toHaveTextContent('الإسراء')
  expect(await screen.findByText('قُلۡ كَفَىٰ بِٱللَّهِ … وَمَن مَّعَهُۥ جَمِيعٗا')).toBeVisible()
  expect(screen.getByRole('button', { name: /Undo.*17:96–97/ })).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Preview passage 17:96–97' }),
  ).toHaveTextContent('Preview passage 17:96–97')
  expect(
    screen.getByRole('button', { name: 'Preview passage 17:96–103' }),
  ).toHaveTextContent('Preview passage 17:96–103')
  expect(
    screen.getByRole('button', { name: /Recited in salah for 17:96–103/ }),
  ).toBeVisible()
})

it('offers the assignment with a warning when one marked word cannot be located', async () => {
  openResult(['17:90:1', '17:92:8', '17:95:99'])

  expect(
    await screen.findByText('Couldn’t locate all marks. Context unavailable.'),
  ).toBeVisible()
  expect(
    screen.getByText('Suggested for salah · Whole passage · 17:87–96'),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: /Recited in salah for 17:87–96/ }),
  ).toBeEnabled()
})

it('uses the saved Foundation layout for a long aayah crossing two quarters', async () => {
  server.use(
    http.get('*/mushaf-reader/page-1.json', () =>
      HttpResponse.json(makePageOneResponse()),
    ),
  )

  openResult(['1:7:1', '1:7:4', '1:7:8'], {
    page: 1,
    edition: 'foundation-1441h',
    first_aayah: [1, 1],
    last_aayah: [1, 7],
  })

  expect(await screen.findByText('Suggested for salah · 1:5–7')).toBeVisible()
  expect(
    screen.getByText('Half page (quarters 3–4) · Marks on 1:7'),
  ).toBeVisible()
  expect(
    screen.getByText('Following aayah outside this assignment.'),
  ).toBeVisible()
})

it('includes crossover marks once when all four assigned page quarters already require the full passage', async () => {
  openResult(['17:88:3', '17:90:1', '17:93:2', '17:95:5', '17:103:6'], {
    last_aayah: [17, 104],
  })

  expect(
    await screen.findByText('Suggested for salah · 17:87–104'),
  ).toBeVisible()
  expect(screen.getAllByText(/^Suggested for salah · /)).toHaveLength(1)
  expect(
    screen.getByText(
      'Full assignment (quarters 1–4, page 292 quarter 4) · Marks on 17:88, 17:90, 17:93, 17:95, 17:103',
    ),
  ).toBeVisible()
})

it('shows the transition across printed pages without adding a second mark', async () => {
  server.use(
    http.get(getQulAssetUrl('p290.json'), () => HttpResponse.json(page290)),
  )
  const { user } = openResult(['17:87:1'])
  await user.click(await screen.findByText('Reading results'))
  const row = screen.getByRole('region', { name: '17:87' })
  expect(await screen.findByText('﴿٨٦﴾')).toBeVisible()
  expect(row).toHaveTextContent('… بِهِۦ عَلَيۡنَا وَكِيلًا ﴿٨٦﴾ إِلَّا رَحۡمَةٗ مِّن …')
  expect(row.querySelectorAll('mark')).toHaveLength(1)
  expect(row.querySelector('mark')).toHaveTextContent('إِلَّا')
  await user.click(screen.getByRole('button', { name: /Full aayah 87/ }))
  expect(row).toHaveTextContent('كَبِيرٗا')
})

it('keeps the first aayah of a surah free of preceding text', async () => {
  const { user } = openResult(['2:1:1'], {
    page: 2,
    first_aayah: [2, 1],
    last_aayah: [2, 5],
  })
  await user.click(await screen.findByText('Reading results'))
  const mark = await screen.findByText('الٓمٓ', { selector: 'mark' })
  expect(mark.closest('[lang="ar"]')?.textContent?.trim()).toBe('الٓمٓ')
})

it('still shows the mistake if the preceding page cannot load', async () => {
  server.use(http.get(getQulAssetUrl('p290.json'), () => HttpResponse.error()))
  const { user } = openResult(['17:87:1'])
  await user.click(await screen.findByText('Reading results'))
  expect(await screen.findByText('إِلَّا', { selector: 'mark' })).toBeVisible()
  expect(screen.queryByText('﴿٨٦﴾')).toBeNull()
})
