import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import { chapters } from '../src/features/quran/quran-fixtures.test-data'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
import isra from '../public/qul-1405h/p288.json'
import entry from './test-utils/occurrences.json'
import {
  questions,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'

const library = '/quran-questions-recall/?view=library'

async function preview(data = entry.data, initialPage = isra) {
  const rows: unknown[] = []
  server.use(
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () =>
        HttpResponse.json({
          items: [
            ...chapters,
            {
              ...chapters[0],
              id: 17,
              verses: 111,
              name: 'Al-Isrāʾ',
              arabic: 'الإسراء',
            },
          ],
        }),
    ),
    http.get(getQulAssetUrl('p288.json'), () => HttpResponse.json(initialPage)),
  )

  const page = renderQuranQuestionsRecallPage(library)
  const { user } = page

  await user.click(
    await screen.findByRole('button', { name: 'Paste a ChatGPT answer' }),
  )
  await user.click(screen.getByRole('textbox', { name: 'Capture JSON' }))
  await user.paste(JSON.stringify({ ...entry, data }))
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

  return page
}

it('reopens three verified matches one at a time and returns from all matches to the selected context', async () => {
  const page = await preview()
  await page.user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )
  await screen.findByRole('link', { name: entry.question })
  page.unmount()
  const { user } = renderQuranQuestionsRecallPage(library)

  await user.click(await screen.findByRole('link', { name: entry.question }))

  const panel = within(
    await screen.findByRole('region', { name: 'Occurrences' }),
  )

  expect(panel.getByText('3 matches · 17:61–17:63')).toBeVisible()
  expect(
    panel.getByRole('button', {
      name: 'Open passage 17:61 · Page 288 · Word 9',
    }),
  ).toBeVisible()
  expect(panel.getByText('قَالَ', { selector: 'mark' })).toBeVisible()
  expect(panel.getByText(/إِبۡلِيسَ/)).toBeVisible()
  expect(panel.queryByRole('button', { name: /Open passage 17:62/ })).toBeNull()

  await user.click(panel.getByRole('button', { name: 'Next match' }))

  const reference = panel.getByRole('button', {
    name: 'Open passage 17:62 · Page 288 · Word 1',
  })

  expect(reference).toBeVisible()
  expect(reference).toHaveTextContent(/^17:62$/)
  expect(panel.getByText('Page 288 · Word 1')).toBeVisible()

  await user.click(panel.getByRole('button', { name: 'Next match' }))

  expect(
    panel.getByRole('button', {
      name: 'Open passage 17:63 · Page 288 · Word 1',
    }),
  ).toBeVisible()

  await user.click(panel.getByRole('button', { name: 'Previous match' }))
  await user.click(panel.getByRole('button', { name: 'Show all matches' }))

  expect(panel.getAllByText('قَالَ', { selector: 'mark' })).toHaveLength(3)

  await user.click(panel.getByRole('button', { name: 'Return to match 2' }))

  expect(panel.getAllByText('قَالَ', { selector: 'mark' })).toHaveLength(1)
  expect(
    panel.getByRole('button', {
      name: 'Open passage 17:62 · Page 288 · Word 1',
    }),
  ).toBeVisible()
  expect(
    screen.getAllByRole('button', { name: /^Open passage / }),
  ).toHaveLength(1)
})

it('keeps the draft and identifies an omitted interior match in a complete search', async () => {
  const data = {
    ...entry.data,
    matches: entry.data.matches.filter((match) => match.ref !== '17:62'),
  }

  await preview(data)

  expect(
    await screen.findByText(
      'data.matches · Missing match at 17:62:1. Add its context or choose examples.',
    ),
  ).toBeVisible()
  expect(screen.getByRole('textbox', { name: 'Capture JSON' })).toHaveValue(
    JSON.stringify({ ...entry, data }),
  )
  expect(
    screen.queryByRole('button', { name: 'Save imported answer' }),
  ).toBeNull()
})

it('labels a partial list as examples without claiming a total', async () => {
  await preview({
    ...entry.data,
    coverage: 'examples',
    matches: entry.data.matches.slice(1),
  })

  expect(await screen.findByText('Examples · 17:61–17:63')).toBeVisible()
  expect(screen.getByText('17:62 · Word 1')).toBeVisible()
  expect(screen.queryByText(/2 matches/)).toBeNull()
})

const repeated = {
  query: 'أن',
  from: '17:59',
  to: '17:59',
  coverage: 'complete',
  matches: [
    { ref: '17:59', context: 'إلا أن كذب' },
    { ref: '17:59', context: 'أن نرسل' },
    { ref: '17:59', context: 'منعنا أن' },
  ],
}

it('shows two distinct positions once each in reading order despite overlapping evidence', async () => {
  const { user } = await preview(repeated)

  expect(await screen.findByText('17:59 · Word 3')).toBeVisible()

  await user.click(
    await screen.findByRole('button', { name: 'Show all matches' }),
  )

  expect(screen.getByText('2 matches · 17:59–17:59')).toBeVisible()
  expect(screen.getByText('17:59 · Word 3')).toBeVisible()
  expect(screen.getByText('17:59 · Word 7')).toBeVisible()
})

it.each([
  [
    { ...entry.data, from: '17:64' },
    'data.to · End the interval at or after its start.',
  ],
  [
    { ...entry.data, from: '17:62' },
    'data.matches.0.ref · Outside the search interval.',
  ],
  [{ ...entry.data, query: 'ـَ' }, 'data.query · Enter Arabic words.'],
  [
    { ...entry.data, query: 'قال?', matches: [] },
    'data.query · Enter Arabic words.',
  ],
  [
    { ...entry.data, coverage: 'examples', matches: [] },
    'data.matches · Provide at least one example.',
  ],
  [
    { ...repeated, matches: [{ ref: '17:59', context: 'أن' }] },
    'data.matches.0.context · Use a wider context to identify one match.',
  ],
  [
    { ...repeated, matches: [{ ref: '17:59', context: 'وما منعنا' }] },
    'data.matches.0.context · Include the query in consecutive words from this aayah.',
  ],
])(
  'retains an invalid draft and reports %s at the affected field',
  async (data, message) => {
    await preview(data)

    expect(await screen.findByText(message)).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Capture JSON' })).toHaveValue(
      JSON.stringify({ ...entry, data }),
    )
    expect(
      screen.queryByRole('button', { name: 'Save imported answer' }),
    ).toBeNull()
  },
)

it('offers retry for an incomplete page and reports zero only after checking the full interval', async () => {
  const incomplete = {
    ...isra,
    lines: isra.lines.map((line) => ({
      ...line,
      tokens: line.tokens.filter((token) => !token.ref?.startsWith('17:62:')),
    })),
  }

  const { user } = await preview(
    { ...entry.data, query: 'موسى', matches: [] },
    incomplete,
  )

  expect(
    await screen.findByText(
      'Could not check the full passage. Preview again to retry.',
    ),
  ).toBeVisible()
  expect(screen.queryByText(/0 matches/)).toBeNull()

  server.use(
    http.get(getQulAssetUrl('p288.json'), () => HttpResponse.json(isra)),
  )

  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

  expect(await screen.findByText('0 matches · 17:61–17:63')).toBeVisible()
})

it('shows the only complete match with its full marked phrase and no navigation', async () => {
  await preview({
    ...entry.data,
    query: 'قال اذهب',
    matches: entry.data.matches.slice(2),
  })

  expect(await screen.findByText('1 match · 17:61–17:63')).toBeVisible()
  expect(screen.getByText('قَالَ ٱذۡهَبۡ', { selector: 'mark' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Next match' })).toBeNull()
})
