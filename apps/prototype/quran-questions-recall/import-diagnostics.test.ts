import { delay, http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import first from '../public/qul-1405h/p289.json'
import last from '../public/qul-1405h/p290.json'
import { makePageOneResponse } from '../src/features/mushaf/quran-foundation.test-data'
import secondEditionFirst from '../public/qul/p289.json'
import {
  getQulAssetUrl,
  fontIntegrity,
} from '../src/features/mushaf/mushaf.test-data'
import { chapterCatalogueEndpoint, server } from '../src/test-server'
import variants from './test-utils/al-isra-alternatives.json'
import comparison from './test-utils/comparison.json'
import explanation from './test-utils/explanation.json'
import sequence from './test-utils/sequence.json'
import cuePage from '../public/qul-1405h/p309.json'
import baqarah from '../public/qul-1405h/p9.json'
import { captureSample, importEntrySchema } from './study-import'
import { defaultQulEdition } from '../src/features/mushaf/mushaf-source'
import { chapters } from '../src/features/quran/quran-fixtures.test-data'
import { prepareImport } from './prepare-import'

function previewCapture(
  capture: unknown,
  edition: Parameters<typeof prepareImport>[1] = defaultQulEdition,
) {
  return prepareImport(
    JSON.stringify(capture),
    edition,
    new AbortController().signal,
  )
}

function previewFoundationAayah() {
  const data = {
    ...variants.data,
    to: variants.data.from,
    matches: variants.data.matches.slice(0, 1),
  }

  return previewCapture({ ...variants, data }, 'foundation-1441h')
}

it.each([
  ['qul-1405h', 'qul-1405h', first, 'examples'],
  ['qul-1421h', 'qul', secondEditionFirst, 'complete'],
] as const)(
  'reports the second static read after the first succeeds in %s without requesting chapters',
  async (edition, folder, page, coverage) => {
    const catalogue: string[] = []
    server.use(
      http.get(chapterCatalogueEndpoint, ({ request }) => {
        catalogue.push(request.url)

        return HttpResponse.error()
      }),
      http.get(getQulAssetUrl('p289.json', folder), () =>
        HttpResponse.json(page),
      ),
      http.get(getQulAssetUrl('p290.json', folder), async () => {
        await delay(40)

        return HttpResponse.text('private-marker', {
          status: 503,
          headers: { 'X-Request-Id': crypto.randomUUID() },
        })
      }),
    )

    const capture = {
      ...variants,
      answer: 'private-marker',
      data: { ...variants.data, coverage },
    }

    const result = await previewCapture(capture, edition)

    expect(catalogue).toEqual([])
    expect.assert(result.failure)
    expect(result.failure.summary).toContain(
      'Operation preview-import\nReason missing-asset\nException Error\n',
    )

    expect(result.failure.summary).toContain(
      'range ok, static-words 1 ok, static-words 2 failed',
    )
    expect(result.failure.summary).toMatch(/Frame mushaf-pages\.ts:\d+:\d+/)
    expect(result.failure.summary).not.toMatch(
      /private-marker|Request |https?:|p290|17:68|[\p{Script=Arabic}]/u,
    )
  },
)

it.each([
  ['malformed-asset', 'SyntaxError', () => HttpResponse.text('private-marker')],
  [
    'malformed-asset',
    'ZodError',
    () => HttpResponse.json({ page: 'private-marker' }),
  ],
  ['wrong-identity', 'RangeError', () => HttpResponse.json(first)],
  [
    'malformed-asset',
    'RangeError',
    () => HttpResponse.json({ ...last, lines: [...last.lines, last.lines[0]] }),
  ],
  [
    'missing-group',
    'Error',
    () =>
      HttpResponse.json({
        ...last,
        lines: last.lines
          .map((line) => ({
            ...line,
            tokens: line.tokens.filter(
              (token) => !token.ref?.startsWith('17:86:'),
            ),
          }))
          .filter((line) => line.tokens.length),
      }),
  ],
  [
    'discontinuous-references',
    'Error',
    () =>
      HttpResponse.json({
        ...last,
        lines: last.lines.map((line) => ({
          ...line,
          tokens: line.tokens.filter((token) => token.ref !== '17:86:2'),
        })),
      }),
  ],
] as const)(
  'reports %s with the original %s and no study data',
  async (reason, exception, respond) => {
    server.use(
      http.get(getQulAssetUrl('p289.json'), () => HttpResponse.json(first)),
      http.get(getQulAssetUrl('p290.json'), respond),
    )

    const result = await previewCapture(variants)

    expect(result?.failure?.summary).toContain(
      `Reason ${reason}\nException ${exception}\n`,
    )
    expect(result?.failure?.summary).not.toMatch(
      /private-marker|17:86|Request |https?:/u,
    )
  },
)

it.each([
  [
    'http',
    'ChapterFailure',
    () => HttpResponse.text('private-marker', { status: 503 }),
  ],
  ['no-response', 'TypeError', () => HttpResponse.error()],
  ['json', 'SyntaxError', () => HttpResponse.text('private-marker')],
  [
    'schema',
    'ZodError',
    () => HttpResponse.json({ items: [{ name: 'private-marker' }] }),
  ],
  ['empty', 'ZodError', () => HttpResponse.json({ items: [] })],
] as const)(
  'reports a single %s catalogue failure for a comparison and joins only readable responses',
  async (reason, exception, respond) => {
    const requestId = crypto.randomUUID()
    server.use(
      http.get(chapterCatalogueEndpoint, () => {
        const response = respond()

        if (response.status) response.headers.set('X-Request-Id', requestId)

        return response
      }),
    )

    const result = await previewCapture(comparison)

    const report = result?.failure?.summary
    expect(report).toContain('Operation preview-import')
    expect(report).toContain(`Reason ${reason}\n`)
    expect(report).toContain(`Exception ${exception}\n`)
    expect(report).toContain('Timeline catalogue failed')
    expect(report?.match(/^Reference .+$/gm)).toHaveLength(1)
    expect(report?.match(/^Request .+$/gm)).toEqual(
      reason === 'no-response' ? null : [`Request ${requestId}`],
    )
    expect(report).not.toMatch(/private-marker|https?:|2:58|7:161/)
  },
)

it('keeps only the first failure when the second page loses its connection before the first responds', async () => {
  const firstResponse = Promise.withResolvers<void>()
  server.use(
    http.get(getQulAssetUrl('p289.json'), async () => {
      await firstResponse.promise

      return HttpResponse.json({})
    }),
    http.get(getQulAssetUrl('p290.json'), () => HttpResponse.error()),
  )

  const result = await previewCapture(variants).finally(firstResponse.resolve)

  expect(result?.failure?.summary).toContain(
    'Reason no-response\nException TypeError',
  )
  expect(result?.failure?.summary).toContain(
    'Timeline range ok, static-words 2 failed\n',
  )
  expect(result?.failure?.summary).not.toMatch(/Request |static-words 1/)
})

it('reports a preview timeout when the deadline passes during local preparation', async () => {
  const deadline = new AbortController()
  const timeout = vi
    .spyOn(AbortSignal, 'timeout')
    .mockReturnValue(deadline.signal)
  onTestFinished(() => timeout.mockRestore())

  const pending = prepareImport(
    captureSample,
    defaultQulEdition,
    new AbortController().signal,
  )
  deadline.abort(new DOMException('private-marker', 'TimeoutError'))
  const result = await pending

  expect(result.failure?.summary).toContain(
    'Reason timeout\nException DOMException',
  )
  expect(result.failure?.summary).toContain('Timeline preview failed')
  expect(result.preview).toBeUndefined()
})

it('reports a deadline during the second read while the caller is active', async () => {
  const caller = new AbortController()
  const deadline = new AbortController()
  const timeout = vi
    .spyOn(AbortSignal, 'timeout')
    .mockReturnValue(deadline.signal)
  onTestFinished(() => timeout.mockRestore())

  server.use(
    http.get(getQulAssetUrl('p289.json'), () => HttpResponse.json(first)),
    http.get(getQulAssetUrl('p290.json'), async () => {
      await delay(40)
      deadline.abort(new DOMException('private-marker', 'TimeoutError'))

      return HttpResponse.error()
    }),
  )

  const result = await prepareImport(
    JSON.stringify(variants),
    'qul-1405h',
    caller.signal,
  )

  expect(caller.signal.aborted).toBe(false)
  expect(result?.failure?.summary).toContain(
    'Reason timeout\nException DOMException',
  )
  expect(result?.failure?.summary).toContain('static-words 2 failed')
  expect(result?.failure?.summary).not.toContain('private-marker')
})

it('identifies a range outside the bundled Foundation delivery after the opening page loads', async () => {
  vi.stubEnv('VITE_MUSHAF_READER_HOSTED_URL', '')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  server.use(
    http.get('*/mushaf-reader/page-1.json', () =>
      HttpResponse.json(makePageOneResponse()),
    ),
  )

  const result = await previewCapture(variants, 'foundation-1441h')

  expect(result?.failure?.summary).toContain('Reason unsupported-delivery')
  expect(result?.failure?.summary).toMatch(
    /foundation-words 1 ok, .*range failed/,
  )
  expect(result?.failure?.summary).not.toContain('Request ')
})

it('reports range resolution when a Foundation page spans the requested aayah but omits it', async () => {
  const directory = 'https://example.test/qul/'
  vi.stubEnv('VITE_MUSHAF_READER_HOSTED_URL', directory)
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  const tokens = ['17:67:1', '17:69:1'].map((reference) => ({
    kind: 'word',
    reference,
    glyph: 'أ',
    arabic: 'كلمة',
  }))

  server.use(
    http.get(`${directory}289`, () =>
      HttpResponse.json({
        number: 289,
        lines: [{ number: 1, tokens }],
        fontSha256: fontIntegrity.slice('sha256-'.length),
      }),
    ),
  )

  const result = await previewFoundationAayah()

  expect(result?.failure?.summary).toContain('Reason range-resolution')
  expect(result?.failure?.summary).toContain('range failed')
})

it('keeps only owned frames for an unexpected preview exception and generates a fresh reference on retry', async () => {
  const error = new ReferenceError('private-marker')
  const assets = `${window.location.origin}${import.meta.env.BASE_URL}assets/`
  error.stack = [
    error.message,
    'private-marker@https://elsewhere.test/assets/main-abcdefgh.js:12:50',
    `preview@${assets}private-marker-abcdefgh.js:9:43`,
    `private-marker@${assets}main-abcdefgh.js:6:123`,
    '    at preview (https://elsewhere.test/mushaf-pages.ts:10:11)',
  ].join('\n')
  const digest = vi.spyOn(crypto.subtle, 'digest').mockRejectedValue(error)
  onTestFinished(() => digest.mockRestore())

  server.use(
    http.get(getQulAssetUrl('p289.json'), () => HttpResponse.json(first)),
    http.get(getQulAssetUrl('p290.json'), () => HttpResponse.json(last)),
  )

  const initial = await previewCapture(variants)
  const retry = await previewCapture(variants)

  expect(initial?.failure?.summary).toContain(
    'Reason unexpected\nException ReferenceError',
  )
  expect(initial?.failure?.summary).toContain('Frame main-abcdefgh.js:6:123')
  expect(initial?.failure?.summary).not.toMatch(
    /private-marker|https?:|12:50|10:11/,
  )
  expect(retry?.failure?.summary).toMatch(/^Reference [0-9a-f-]{36}$/m)
  expect(retry?.failure?.reference).not.toBe(initial?.failure?.reference)
})

it.each([
  ['{', 'Paste one valid JSON object.'],
  ['{"version":5}', 'version · Use version 1 or 2.'],
  [
    JSON.stringify({
      ...variants,
      data: { ...variants.data, queries: ['قال', 'ثم / لا'] },
    }),
    'data.queries.1 · Use data.queries for alternatives instead of a slash.',
  ],
  [
    JSON.stringify({ ...variants, data: { ...variants.data, matches: [] } }),
    'data.matches · Provide at least one example.',
  ],
])('returns only the validation message “$1”', async (raw, message) => {
  const result = await prepareImport(
    raw,
    'qul-1405h',
    new AbortController().signal,
  )

  expect(result).toEqual({ errors: [message] })
})

it.each([
  ['explanation', explanation],
  [
    'version 1',
    {
      ...importEntrySchema.parse(JSON.parse(captureSample)),
      references: [{ range: '1:1', word: 'بسم' }],
    },
  ],
] as const)(
  'reports missing configuration before the %s catalogue request',
  async (_, capture) => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    onTestFinished(() => {
      vi.unstubAllEnvs()
    })

    const result = await previewCapture(capture)

    expect(result?.failure?.summary).toContain(
      'Reason client-configuration\nStatus unknown\nMilestones started\n',
    )
    expect(result?.failure?.summary).not.toContain('Request ')
  },
)

it.each([
  { capture: sequence, page: cuePage, destination: 310 },
  { capture: comparison, page: baqarah, destination: 171 },
])(
  'reports a missing group in a $capture.type preview without returning an answer',
  async ({ capture, page, destination }) => {
    server.use(
      http.get(getQulAssetUrl(`p${page.page}.json`), () =>
        HttpResponse.json(page),
      ),
      http.get(getQulAssetUrl(`p${destination}.json`), () =>
        HttpResponse.json({ ...first, page: destination }),
      ),
    )

    const result = await previewCapture(capture)

    expect(result?.failure?.summary).toContain('Reason missing-group')
    expect(result?.failure?.summary).toContain('references failed')
    expect(result?.preview).toBeUndefined()
  },
)

it.each([
  ['comparison', comparison],
  [
    'version 1',
    {
      ...importEntrySchema.parse(JSON.parse(captureSample)),
      references: [{ range: '2:58' }],
    },
  ],
] as const)(
  'reports a missing chapter for a valid %s reference',
  async (_, capture) => {
    server.use(
      http.get(chapterCatalogueEndpoint, () =>
        HttpResponse.json({ items: chapters.slice(0, 1) }),
      ),
    )

    const result = await previewCapture(capture)

    expect(result.failure?.summary).toContain('Reason missing-chapter')
    expect(result.failure?.summary).toContain(
      'Timeline catalogue ok, references failed',
    )
    expect(result.errors).toBeUndefined()
  },
)

it.each([
  [
    {
      ...importEntrySchema.parse(JSON.parse(captureSample)),
      references: [{ range: '1:8' }],
    },
    'references.0.range',
  ],
  [{ ...comparison, data: { ...comparison.data, left: '115:1' } }, 'data.left'],
  [
    { ...explanation, data: { ...explanation.data, phrase: 'ليس هنا' } },
    'data.phrase',
  ],
  [
    {
      ...sequence,
      data: { steps: sequence.data.steps.slice(1).concat(sequence.data.steps) },
    },
    'data.steps.1.from',
  ],
] as const)(
  'returns a field error for $1 without a diagnostic',
  async (capture, field) => {
    server.use(
      http.get(getQulAssetUrl('p9.json'), () => HttpResponse.json(baqarah)),
    )

    const result = await previewCapture(capture)

    expect(result.errors?.[0]).toContain(`${field} · `)
    expect(result.failure).toBeUndefined()
  },
)

it.each([
  ['missing-asset', () => new HttpResponse(null, { status: 404 })],
  [
    'malformed-asset',
    () =>
      HttpResponse.json({
        number: 289,
        lines: [{ number: 1, tokens: [] }],
        fontSha256: fontIntegrity.slice('sha256-'.length),
      }),
  ],
  [
    'wrong-identity',
    () =>
      HttpResponse.json({
        number: 290,
        lines: [],
        fontSha256: fontIntegrity.slice('sha256-'.length),
      }),
  ],
  [
    'malformed-asset',
    () =>
      HttpResponse.json({
        number: 289,
        lines: [],
        fontSha256: fontIntegrity.slice('sha256-'.length),
      }),
  ],
] as const)(
  'preserves the Foundation read failure %s during range resolution',
  async (reason, respond) => {
    const directory = 'https://example.test/qul/'
    vi.stubEnv('VITE_MUSHAF_READER_HOSTED_URL', directory)
    onTestFinished(() => {
      vi.unstubAllEnvs()
    })

    server.use(http.get(`${directory}289`, respond))

    const result = await previewFoundationAayah()

    expect(result.failure?.summary).toContain(`Reason ${reason}`)
    expect(result.failure?.summary).toContain(
      'Timeline foundation-words 1 failed',
    )
  },
)
