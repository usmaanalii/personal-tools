import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { VocabularyStatusResponseSchema } from '@scratch-pages/api-contracts/quran-vocabulary'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, expect, it } from 'vitest'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import {
  mockVocabularyPage,
  readerAuth,
  learnedWordsUrl,
} from './test-utils/vocabulary-learning'
import {
  buildSecondPageResponse,
  resetVocabularyReader,
} from './test-utils/vocabulary-reader'

const readerPath = '/quran-vocabulary-tracker/?page=1'

afterEach(resetVocabularyReader)

function buildCoveragePageResponse() {
  return HttpResponse.json({
    page: 1,
    fontIntegrity,
    lines: [
      {
        type: 'ayah',
        centered: true,
        tokens: [
          { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' },
          { glyph: '', ref: '1:1:2', text: 'اللَّهِ' },
        ],
      },
    ],
  })
}

it.each([
  { known: 0, unknown: 1, unverified: 0, percent: 0 },
  { known: 0, unknown: 100, unverified: 0, percent: 0 },
  { known: 25, unknown: 75, unverified: 0, percent: 25 },
  { known: 60, unknown: 30, unverified: 10, percent: 60 },
  { known: 2, unknown: 1, unverified: 0, percent: 67 },
  { known: 100, unknown: 0, unverified: 0, percent: 100 },
])(
  'shows $percent% coverage for $known known, $unknown unknown and $unverified unverified words',
  async ({ known, unknown, unverified, percent }) => {
    const user = userEvent.setup()
    const verified = known + unknown
    const suffix = unverified ? `, ${unverified} unverified` : ''
    const items = [
      ...Array<string>(known).fill('known'),
      ...Array<string>(unknown).fill('unknown'),
      ...Array<string>(unverified).fill('unresolved'),
    ].map((status, index) => ({ occurrence: `2:${index + 1}:1`, status }))

    const tokens = items.map(({ occurrence }) => ({
      glyph: '',
      ref: occurrence,
      text: 'اللَّهِ',
    }))

    mockVocabularyPage({ meanings: {} })
    server.use(
      http.get(getQulAssetUrl('p1.json'), () =>
        HttpResponse.json({
          page: 1,
          fontIntegrity,
          lines: [{ type: 'ayah', centered: true, tokens }],
        }),
      ),
      http.post(`${learnedWordsUrl}/status`, () =>
        HttpResponse.json(VocabularyStatusResponseSchema.parse({ items })),
      ),
    )

    renderAtPath(readerPath, readerAuth)
    await user.click(
      await screen.findByRole('button', { name: 'Show controls' }),
    )
    await user.click(screen.getByRole('button', { name: 'Reading settings' }))

    expect(
      await screen.findByText(
        `${known} of ${verified} verified word occurrences`,
      ),
    ).toBeVisible()
    expect(
      screen.getByText(`Page coverage: ${percent}% confirmed${suffix}`),
    ).toBeVisible()
  },
)

it('shows the verified word count after a successful retry', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: {} })
  server.use(
    http.post(
      `${learnedWordsUrl}/status`,
      () => new HttpResponse(null, { status: 503 }),
    ),
  )

  renderAtPath(readerPath, readerAuth)
  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Reading settings' }))

  expect(await screen.findByText('Page coverage unavailable')).toBeVisible()
  server.use(
    http.post(`${learnedWordsUrl}/status`, () =>
      HttpResponse.json({ items: [{ occurrence: '1:1:1', status: 'known' }] }),
    ),
  )

  await user.click(screen.getByRole('button', { name: 'Try again' }))

  expect(
    await screen.findByText('1 of 1 verified word occurrences'),
  ).toBeVisible()
})

it('shows the unverified count beside the confirmed percentage', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: {} })
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildCoveragePageResponse),
    http.post(`${learnedWordsUrl}/status`, () =>
      HttpResponse.json({
        items: [
          { occurrence: '1:1:1', status: 'known' },
          { occurrence: '1:1:2', status: 'unresolved' },
        ],
      }),
    ),
  )

  renderAtPath(readerPath, readerAuth)
  await screen.findByRole('button', { name: 'بِسۡمِ', description: 'Known' })
  await user.click(screen.getByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Reading settings' }))

  expect(
    screen.getByText('Page coverage: 50% confirmed, 1 unverified'),
  ).toBeVisible()
})

it('counts a missing word status as unverified', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: {} })
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildCoveragePageResponse),
    http.post(`${learnedWordsUrl}/status`, () =>
      HttpResponse.json({
        items: [{ occurrence: '1:1:1', status: 'known' }],
      }),
    ),
  )

  renderAtPath(readerPath, readerAuth)
  await screen.findByRole('button', { name: 'بِسۡمِ', description: 'Known' })
  await user.click(screen.getByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Reading settings' }))

  expect(
    screen.getByText('Page coverage: 50% confirmed, 1 unverified'),
  ).toBeVisible()
})

it('shows coverage as unavailable when every word is unverified', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: {} })
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildCoveragePageResponse),
    http.post(`${learnedWordsUrl}/status`, () =>
      HttpResponse.json({
        items: [
          { occurrence: '1:1:1', status: 'unresolved' },
          { occurrence: '1:1:2', status: 'unresolved' },
        ],
      }),
    ),
  )

  renderAtPath(readerPath, readerAuth)
  await screen.findByRole('button', { name: 'بِسۡمِ' })
  await user.click(screen.getByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Reading settings' }))

  expect(
    await screen.findByText('Page coverage unavailable, 2 unverified'),
  ).toBeVisible()
})

it('updates coverage on the next page even with highlighting off', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: {} })
  server.use(
    http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.post(`${learnedWordsUrl}/status`, async ({ request }) => {
      const body: unknown = await request.json()
      if (
        !body ||
        typeof body !== 'object' ||
        !('occurrences' in body) ||
        !Array.isArray(body.occurrences)
      )
        return new HttpResponse(null, { status: 400 })
      return HttpResponse.json({
        items: body.occurrences.map((occurrence: string) => ({
          occurrence,
          status: occurrence === '1:1:1' ? 'known' : 'unknown',
        })),
      })
    }),
  )

  renderAtPath(readerPath, readerAuth)
  await screen.findByRole('button', { name: 'بِسۡمِ', description: 'Known' })
  await user.click(screen.getByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Reading settings' }))
  expect(screen.getByText('Page coverage: 100% confirmed')).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: /^Highlight known words/ }),
  )
  expect(screen.getByText('Page coverage: 100% confirmed')).toBeVisible()
  await user.keyboard('{Escape}')
  await user.click(screen.getByRole('button', { name: 'Next page' }))
  await screen.findByRole('button', { name: 'الم' })
  await user.click(screen.getByRole('button', { name: 'Reading settings' }))

  expect(await screen.findByText('Page coverage: 0% confirmed')).toBeVisible()
})

it('counts only selectable words towards page coverage', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: {} })
  server.use(
    http.get(getQulAssetUrl('p1.json'), () =>
      HttpResponse.json({
        page: 1,
        fontIntegrity,
        lines: [
          { type: 'basmallah', centered: true },
          {
            type: 'ayah',
            centered: true,
            tokens: [
              { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' },
              { glyph: '', ref: '1:1:2', text: 'اللَّهِ' },
              { glyph: '', ref: '1:1:3', text: 'اللَّهِ' },
              { glyph: '', ref: null, text: '١' },
            ],
          },
        ],
      }),
    ),
    http.post(`${learnedWordsUrl}/status`, async ({ request }) => {
      expect(await request.json()).toEqual({
        occurrences: ['1:1:1', '1:1:2', '1:1:3'],
      })
      return HttpResponse.json({
        items: [
          { occurrence: '1:1:1', status: 'known' },
          { occurrence: '1:1:2', status: 'known' },
          { occurrence: '1:1:3', status: 'unknown' },
        ],
      })
    }),
  )

  renderAtPath(readerPath, readerAuth)
  await screen.findByRole('button', { name: 'بِسۡمِ', description: 'Known' })
  await user.click(screen.getByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Reading settings' }))

  expect(screen.getByText('Page coverage: 67% confirmed')).toBeVisible()
})
