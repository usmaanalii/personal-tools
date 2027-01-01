import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '../src/test-server'
import prefix from './test-utils/al-isra-occurrence-variants.json'
import variants from './test-utils/al-isra-alternatives.json'
import early from '../public/qul-1405h/p289.json'
import late from '../public/qul-1405h/p290.json'
import secondEarly from '../public/qul/p289.json'
import secondLate from '../public/qul/p290.json'
import {
  getQulAssetUrl,
  buildFontResponse,
  fontIntegrity,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import isra from '../public/qul-1405h/p288.json'
import entry from './test-utils/occurrences.json'
import musa from './test-utils/musa-occurrence-contexts.json'
import { buildPageHandlers } from './test-utils/study-editions'
import {
  questions,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'

const library = '/quran-questions-recall/?view=library'

async function preview(
  data: unknown = entry.data,
  initialPage = isra,
  capture: typeof entry | typeof variants = entry,
  edition?: 'qul-1405h' | 'qul-1421h',
) {
  const rows: unknown[] = []
  server.use(
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => new HttpResponse(null, { status: 403 }),
    ),
    http.get(getQulAssetUrl('p288.json'), () => HttpResponse.json(initialPage)),
  )

  const page = renderQuranQuestionsRecallPage(library, edition)
  const { user } = page

  await user.click(
    await screen.findByRole('button', { name: 'Paste a ChatGPT answer' }),
  )
  await user.click(screen.getByRole('textbox', { name: 'Capture JSON' }))
  await user.paste(JSON.stringify({ ...capture, data }))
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

it('shows examples without a total when an uncited page is unavailable', async () => {
  server.use(http.get(getQulAssetUrl('p289.json'), () => HttpResponse.error()))

  await preview({
    ...entry.data,
    to: '17:68',
    coverage: 'examples',
    matches: entry.data.matches.slice(1),
  })

  expect(await screen.findByText('Examples · 17:61–17:68')).toBeVisible()
  expect(screen.getByText('17:62 · Word 1')).toBeVisible()
  expect(screen.queryByText(/2 matches/)).toBeNull()
})

it.each([
  ['qul-1405h', 'qul-1405h'],
  ['qul-1421h', 'qul'],
] as const)(
  'reopens four Musa phrases in order and covers them on all three pages in %s',
  async (edition, folder) => {
    mockPageFontAndGetRegistry()
    server.use(
      ...[313, 377, 389].flatMap((page) =>
        buildPageHandlers(`${folder}/p${page}`),
      ),
    )

    const phrases = [
      'وَٱضۡمُمۡ يَدَكَ إِلَىٰ جَنَاحِكَ',
      'وَأَدۡخِلۡ يَدَكَ فِي جَيۡبِكَ',
      'ٱسۡلُكۡ يَدَكَ فِي جَيۡبِكَ',
      'وَٱضۡمُمۡ إِلَيۡكَ جَنَاحَكَ مِنَ ٱلرَّهۡبِۖ',
    ]

    const page = await preview(musa.data, isra, musa, edition)
    await page.user.click(
      await screen.findByRole('button', { name: 'Show all matches' }),
    )

    expect(screen.getAllByRole('mark').map((mark) => mark.textContent)).toEqual(
      phrases,
    )
    expect(screen.getByText(/فَذَٰنِكَ بُرۡهَٰنَانِ/)).toBeVisible()

    await page.user.click(
      screen.getByRole('button', { name: 'Save imported answer' }),
    )
    await screen.findByRole('link', { name: musa.question })
    page.unmount()

    const locations = [
      'Open passage 20:22 · Page 313 · Word 1',
      'Open passage 27:12 · Page 377 · Word 1',
      'Open passage 28:32 · Page 389 · Word 1',
      'Open passage 28:32 · Page 389 · Word 10',
    ]
    const betweenPhrases = 'تَخۡرُجۡبَيۡضَآءَمِنۡغَيۡرِسُوٓءٖ'

    for (const { ref, number, targets, continuation } of [
      {
        ref: '20:22',
        number: 313,
        targets: phrases.slice(0, 1),
        continuation: 'تَخۡرُجۡ',
      },
      {
        ref: '27:12',
        number: 377,
        targets: phrases.slice(1, 2),
        continuation: 'تَخۡرُجۡ',
      },
      {
        ref: '28:32',
        number: 389,
        targets: phrases.slice(2),
        continuation: 'فَذَٰنِكَ',
      },
    ]) {
      const saved = renderQuranQuestionsRecallPage(library, edition)
      const { user } = saved

      await user.click(await screen.findByRole('link', { name: musa.question }))
      const panel = within(
        await screen.findByRole('region', { name: 'Occurrences' }),
      )

      await user.click(panel.getByRole('button', { name: 'Show all matches' }))

      const links = panel.getAllByRole('button', { name: /^Open passage / })

      expect(
        panel.getAllByRole('mark').map((mark) => mark.textContent),
      ).toEqual(phrases)
      expect(links).toHaveLength(locations.length)

      locations.forEach((location, index) => {
        expect(links[index]).toHaveAccessibleName(location)
      })

      await user.click(
        panel.getByRole('button', {
          name: `Open passage ${ref} · Page ${number} · Word 1`,
        }),
      )
      await user.click(
        await screen.findByRole('button', { name: `Recall ${ref}` }),
      )
      const dialog = within(await screen.findByRole('dialog'))
      const sheet = await dialog.findByRole('region', {
        name: `Page ${number}`,
      })

      const concealed = targets.map((phrase) =>
        'Missing word'.repeat(phrase.split(' ').length),
      )

      expect(within(sheet).getAllByText('Missing word')).toHaveLength(
        targets.join(' ').split(' ').length,
      )
      expect(sheet).toHaveTextContent(
        concealed.join(betweenPhrases) + continuation,
      )
      expect(dialog.queryByText(musa.recall.reveal)).toBeNull()

      await user.click(dialog.getByRole('button', { name: 'Reveal answer' }))

      expect(dialog.getByText(musa.recall.reveal)).toBeVisible()
      expect(sheet).toHaveTextContent(
        targets.join(betweenPhrases).replaceAll(' ', '') + continuation,
      )
      expect(within(sheet).queryByText('Missing word')).toBeNull()

      saved.unmount()
    }
  },
)

it.each([
  ['omitted', 'تخرج بيضاء غير سوء آية أخرى'],
  ['substituted', 'تخرج بيضاء من غير سوء آيات أخرى'],
  ['reordered', 'تخرج بيضاء غير من سوء آية أخرى'],
  ['misspelled', 'تخرج بيضااء من غير سوء آية أخرى'],
])(
  'reports %s context words separately from a missing query',
  async (_, ending) => {
    server.use(...buildPageHandlers('qul-1405h/p313'))
    const context = `${musa.data.queries[0]} ${ending}`
    const data = { ...musa.data, matches: [{ ref: '20:22', context }] }

    await preview(data, isra, musa)

    expect(
      await screen.findByText(
        'data.matches.0.context · Check the spelling and order of the words against this aayah.',
      ),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Save imported answer' }),
    ).toBeNull()
  },
)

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

const { from, to, coverage, matches } = entry.data
const range = { from, to, coverage, matches }

it.each([
  [
    { ...range, queries: ['قال', 'اذهب'] },
    'data.matches.2.context · Include only one matching phrase.',
  ],
  [
    { ...range, query: 'ثم لا تجدوا / ثم لا تجد' },
    'data.query · Use data.queries for alternatives instead of a slash.',
  ],
  [range, 'data · Provide either query or queries, never both.'],
  [
    { ...entry.data, queries: ['قال', 'اذهب'] },
    'data · Provide either query or queries, never both.',
  ],
  [
    { ...range, queries: [] },
    'data.queries · Provide at least two phrases or use query.',
  ],
  [
    { ...range, queries: ['قال', 'abc'] },
    'data.queries.1 · Enter Arabic words.',
  ],
  [
    { ...range, queries: ['قال', 'قال اذهب'] },
    'data.queries · Phrases overlap at 17:63:1. Use distinct alternatives.',
  ],
  [
    { ...range, queries: ['قال', 'طينا'] },
    'data.matches · Missing match at 17:61:13. Add its context or choose examples.',
  ],
  [
    { ...entry.data, to: '17:112' },
    'data.to · Enter a valid aayah such as 17:68.',
  ],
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
      tokens: line.tokens.filter((token) => token.ref !== '17:62:2'),
    })),
  }

  const { user } = await preview(
    { ...entry.data, query: 'موسى', matches: [] },
    incomplete,
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Select Preview answer to retry.',
  )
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

it.each([
  ['qul-1405h', 'qul-1405h', early, late],
  ['qul-1421h', 'qul', secondEarly, secondLate],
] as const)(
  'checks all four prefix examples in %s without a live catalogue',
  async (edition, folder, first, last) => {
    server.use(
      http.get(getQulAssetUrl('p289.json', folder), () =>
        HttpResponse.json(first),
      ),
      http.get(getQulAssetUrl('p290.json', folder), () =>
        HttpResponse.json(last),
      ),
    )
    const { user } = await preview(prefix.data, isra, prefix, edition)
    await user.click(
      await screen.findByRole('button', { name: 'Show all matches' }),
    )
    expect(screen.getAllByText('ثُمَّ لَا', { selector: 'mark' })).toHaveLength(4)
    for (const ref of [
      '17:68 · Word 11',
      '17:69 · Word 16',
      '17:75 · Word 7',
      '17:86 · Word 7',
    ])
      expect(screen.getByText(ref)).toBeVisible()
  },
)

it('focuses retry and copies a safe second-page report before saving and reopening both forms', async () => {
  server.use(
    http.get(getQulAssetUrl('p289.json'), () => HttpResponse.json(early)),
    http.get(
      getQulAssetUrl('p290.json'),
      () => new HttpResponse(null, { status: 503 }),
    ),
  )

  const page = await preview(variants.data, isra, variants)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t check the passage. Select Preview answer to retry.',
  )
  const retry = screen.getByRole('button', { name: 'Preview answer' })
  expect(retry).toHaveFocus()
  expect(screen.getByLabelText('Capture JSON')).toBeValid()
  expect(
    screen.queryByRole('button', { name: 'Save imported answer' }),
  ).toBeNull()

  await page.user.click(
    screen.getByRole('button', { name: 'Copy diagnostics' }),
  )
  const summary = await navigator.clipboard.readText()

  expect(await screen.findByText('Diagnostics copied.')).toBeVisible()
  expect(summary).toContain('Operation preview-import')
  expect(summary).toContain('static-words 2 failed')
  expect(summary).not.toMatch(/Request |17:68|p290|[\u0600-\u06ff]/)
  expect(screen.getByText(/^Reference/)).toHaveTextContent(
    `Reference ${summary.match(/^Reference ([a-f0-9]{8})-/m)?.[1]}`,
  )

  server.use(
    http.get(getQulAssetUrl('p290.json'), () => HttpResponse.json(late)),
  )

  await page.user.click(retry)
  await page.user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )
  await screen.findByRole('link', { name: variants.question })
  expect(screen.queryByRole('button', { name: 'Copy diagnostics' })).toBeNull()

  page.unmount()
  const { user } = renderQuranQuestionsRecallPage(library)
  await user.click(await screen.findByRole('link', { name: variants.question }))
  const panel = within(
    await screen.findByRole('region', { name: 'Occurrences' }),
  )
  expect(panel.getByText('ثُمَّ لَا تَجِدُواْ', { selector: 'mark' })).toBeVisible()
  await user.click(panel.getByRole('button', { name: 'Show all matches' }))
  expect(panel.getAllByText('ثُمَّ لَا تَجِدُواْ', { selector: 'mark' })).toHaveLength(
    2,
  )
  expect(panel.getAllByText('ثُمَّ لَا تَجِدُ', { selector: 'mark' })).toHaveLength(2)
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p290.json'), () =>
      HttpResponse.json({ ...late, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p290.woff2'), buildFontResponse),
  )
  await user.click(
    panel.getByRole('button', {
      name: 'Open passage 17:86 · Page 290 · Word 7',
    }),
  )
  await user.click(await screen.findByRole('button', { name: 'Recall 17:86' }))
  const dialog = within(await screen.findByRole('dialog'))
  const sheet = await dialog.findByRole('region', { name: 'Page 290' })
  expect(within(sheet).getAllByText('Missing word')).toHaveLength(3)
  expect(dialog.getByText(variants.recall.prompt)).toBeVisible()
  expect(dialog.queryByText(variants.recall.reveal)).toBeNull()
  await user.click(dialog.getByRole('button', { name: 'Reveal answer' }))
  expect(dialog.getByText(variants.recall.reveal)).toBeVisible()
  expect(within(sheet).queryByText('Missing word')).toBeNull()
})

it('counts equivalent alternatives once and checks complete coverage of both forms in 1421H', async () => {
  server.use(
    http.get(getQulAssetUrl('p289.json', 'qul'), () =>
      HttpResponse.json(secondEarly),
    ),
    http.get(getQulAssetUrl('p290.json', 'qul'), () =>
      HttpResponse.json(secondLate),
    ),
  )
  await preview(
    {
      ...variants.data,
      coverage: 'complete',
      queries: [...variants.data.queries, 'ثُمَّ   لَا تَجِدُ'],
    },
    isra,
    variants,
    'qul-1421h',
  )
  expect(await screen.findByText('4 matches · 17:68–17:86')).toBeVisible()
})

it('keeps an unexpected preview exception out of the alert and offers no save', async () => {
  const digest = vi
    .spyOn(crypto.subtle, 'digest')
    .mockRejectedValueOnce(new Error('private-marker'))
  onTestFinished(() => digest.mockRestore())

  await preview()

  const alert = await screen.findByRole('alert')
  expect(alert).not.toHaveTextContent('private-marker')
  expect(alert).toHaveTextContent(/try again|retry/i)
  expect(
    screen.queryByRole('button', { name: 'Save imported answer' }),
  ).toBeNull()
})

it('cancels pending page reads without an alert when the learner closes the import', async () => {
  const started = Promise.withResolvers<AbortSignal>()
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(HttpResponse.error()))

  server.use(
    http.get(getQulAssetUrl('p289.json'), () => HttpResponse.json(early)),
    http.get(getQulAssetUrl('p290.json'), ({ request }) => {
      started.resolve(request.signal)

      return pending.promise
    }),
  )

  const { user } = await preview(variants.data, isra, variants)
  const signal = await started.promise

  await user.click(screen.getByRole('button', { name: 'Cancel import' }))
  pending.resolve(HttpResponse.error())

  expect(signal.aborted).toBe(true)
  expect(
    screen.getByRole('button', { name: 'Paste a ChatGPT answer' }),
  ).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('copies the malformed asset reason and withholds the preview', async () => {
  const { user } = await preview(entry.data, { ...isra, lines: [] })

  await user.click(
    await screen.findByRole('button', { name: 'Copy diagnostics' }),
  )

  expect(await navigator.clipboard.readText()).toContain(
    'Reason malformed-asset',
  )
  expect(screen.queryByRole('heading', { name: 'Answer preview' })).toBeNull()
})
