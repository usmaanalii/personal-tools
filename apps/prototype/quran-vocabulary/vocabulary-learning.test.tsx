import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import {
  buildFontResponse,
  buildQulPageResponse,
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import App from '../src/app/app'
import {
  buildSecondPageResponse,
  renderAtPath,
  resetVocabularyReader,
} from './test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

function arrangeLearningService() {
  vi.stubEnv('VITE_QURAN_VOCABULARY_LEARNING', 'true')
  vi.stubEnv('VITE_SUPABASE_URL', 'https://vocabulary.example')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-public-key')
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })
}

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

function renderSignedIn(path: string) {
  window.history.pushState({}, '', path)
  render(
    <App
      auth={{
        observeSession(listener) {
          listener({
            status: 'authenticated',
            identity: { id: 'reader', label: 'Reader' },
          })
          return () => {}
        },
        signIn: async () => {},
        signOut: async () => {},
        getVocabularyAccessToken: async () => 'user-session',
      }}
    />,
  )
}

it('offers sign-in with a return link to the translated word', async () => {
  vi.stubEnv('VITE_QURAN_VOCABULARY_LEARNING', 'true')
  const path = '/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1'
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })

  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ '1:1:1': 'In the name' }),
    ),
  )

  renderAtPath(path)
  await screen.findByText('In the name')

  const link = await screen.findByRole('link', { name: 'Sign in to learn' })

  expect(link).toHaveAttribute(
    'href',
    `/sign-in/?${new URLSearchParams({ returnTo: path })}`,
  )
})

it('keeps the meaning available without offering learning when the service is disabled', async () => {
  vi.stubEnv('VITE_QURAN_VOCABULARY_LEARNING', 'false')
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })

  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ '1:1:1': 'In the name' }),
    ),
  )

  renderAtPath('/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1')

  expect(await screen.findByText('In the name')).toBeVisible()
  expect(
    screen.queryByRole('link', { name: 'Sign in to learn' }),
  ).not.toBeInTheDocument()
})

it('keeps word details open and shows Known after the server confirms learning', async () => {
  const user = userEvent.setup()
  const occurrence = '1:1:1'
  const url =
    'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning'
  arrangeLearningService()

  const confirmed = new Set<string>()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ [occurrence]: 'In the name' }),
    ),
    http.post(url, async ({ request }) => {
      expect(request.headers.get('authorization')).toBe('Bearer user-session')
      const payload: unknown = await request.json()

      if (
        payload &&
        typeof payload === 'object' &&
        'action' in payload &&
        payload.action === 'learn'
      ) {
        expect(payload).toEqual({ action: 'learn', occurrence })
        confirmed.add(occurrence)

        return HttpResponse.json({
          occurrence,
          learnedAt: '2026-12-20T14:30:00.000Z',
        })
      }

      return HttpResponse.json({
        results: [
          {
            occurrence,
            status: confirmed.has(occurrence) ? 'known' : 'unknown',
          },
        ],
      })
    }),
  )

  renderSignedIn('/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1')
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Word details' }),
  )
  await dialog.findByText('In the name')

  await user.click(await dialog.findByRole('button', { name: 'Mark as known' }))

  expect(await dialog.findByText('Known')).toBeVisible()
  await user.click(dialog.getByRole('button', { name: 'Close word details' }))
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(await screen.findByText('Page coverage: 100% confirmed')).toBeVisible()
})

it('offers a retry and keeps the word unlearned when saving fails', async () => {
  const user = userEvent.setup()
  const occurrence = '1:1:1'
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ [occurrence]: 'In the name' }),
    ),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      async ({ request }) => {
        const body: unknown = await request.json()

        if (
          body &&
          typeof body === 'object' &&
          'action' in body &&
          body.action === 'learn'
        ) {
          return HttpResponse.json(
            { error: 'temporarily_unavailable' },
            { status: 503 },
          )
        }

        return HttpResponse.json({
          results: [{ occurrence, status: 'unknown' }],
        })
      },
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1')
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Word details' }),
  )

  await user.click(await dialog.findByRole('button', { name: 'Mark as known' }))

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Could not save this change.',
  )
  expect(dialog.getByRole('button', { name: 'Mark as known' })).toBeEnabled()
})

it('restores the Known state through Undo after removing a word with no translation', async () => {
  const user = userEvent.setup()
  const occurrence = '1:1:1'
  const removalId = '18300000-0000-4000-8000-000000000099'
  const known = new Set([occurrence])
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get('*/qul/english-wbw-translation.json', () => HttpResponse.json({})),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      async ({ request }) => {
        const command: unknown = await request.json()

        if (
          command &&
          typeof command === 'object' &&
          'action' in command &&
          command.action === 'remove'
        ) {
          expect(command).toEqual({ action: 'remove', occurrence })
          known.delete(occurrence)

          return HttpResponse.json({ removalId })
        }

        if (
          command &&
          typeof command === 'object' &&
          'action' in command &&
          command.action === 'undo'
        ) {
          expect(command).toEqual({ action: 'undo', occurrence, removalId })
          known.add(occurrence)

          return HttpResponse.json({
            occurrence,
            learnedAt: '2026-12-20T14:30:00.000Z',
          })
        }

        return HttpResponse.json({
          results: [
            { occurrence, status: known.has(occurrence) ? 'known' : 'unknown' },
          ],
        })
      },
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1')
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Word details' }),
  )

  await user.click(
    await dialog.findByRole('button', { name: 'Remove from known words' }),
  )
  await user.click(await dialog.findByRole('button', { name: 'Undo removal' }))

  expect(await dialog.findByText('Known')).toBeVisible()
})

it('keeps the Known description when the reader turns off highlighting', async () => {
  const user = userEvent.setup()
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      () =>
        HttpResponse.json({
          results: [{ occurrence: '1:1:1', status: 'known' }],
        }),
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1')
  const learnedWord = await screen.findByRole('button', {
    name: 'بِسۡمِ',
    description: 'Known',
  })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  const toggle = screen.getByRole('button', {
    name: 'Highlight known words',
    pressed: true,
  })
  await user.click(toggle)

  expect(toggle).toHaveAttribute('aria-pressed', 'false')
  expect(learnedWord).toHaveAccessibleDescription('Known')
})

it('shows a word learned on another device when the reader regains focus', async () => {
  const occurrence = '1:1:1'
  const known = new Set<string>()
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ [occurrence]: 'In the name' }),
    ),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      () =>
        HttpResponse.json({
          results: [
            { occurrence, status: known.has(occurrence) ? 'known' : 'unknown' },
          ],
        }),
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1')
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Word details' }),
  )
  await dialog.findByRole('button', { name: 'Mark as known' })

  known.add(occurrence)
  window.dispatchEvent(new Event('focus'))

  expect(await dialog.findByText('Known')).toBeVisible()
})

it('offers to retry an unavailable page lookup and then shows the confirmed Known state', async () => {
  const user = userEvent.setup()
  const occurrence = '1:1:1'
  const service =
    'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning'
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ [occurrence]: 'In the name' }),
    ),
    http.post(service, () =>
      HttpResponse.json({ error: 'temporarily_unavailable' }, { status: 503 }),
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1')
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Word details' }),
  )
  await dialog.findByRole('alert')
  server.use(
    http.post(service, () =>
      HttpResponse.json({ results: [{ occurrence, status: 'known' }] }),
    ),
  )

  await user.click(dialog.getByRole('button', { name: 'Retry known words' }))

  expect(await dialog.findByText('Known')).toBeVisible()
})

it('offers to learn again after removal when the occurrence has a translation', async () => {
  const user = userEvent.setup()
  const occurrence = '1:1:1'
  const removalId = '18300000-0000-4000-8000-000000000099'
  const known = new Set([occurrence])
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ [occurrence]: 'In the name' }),
    ),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      async ({ request }) => {
        const command: unknown = await request.json()

        if (
          command &&
          typeof command === 'object' &&
          'action' in command &&
          command.action === 'remove'
        ) {
          known.delete(occurrence)

          return HttpResponse.json({ removalId })
        }

        return HttpResponse.json({
          results: [
            { occurrence, status: known.has(occurrence) ? 'known' : 'unknown' },
          ],
        })
      },
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1')
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Word details' }),
  )
  await user.click(
    await dialog.findByRole('button', { name: 'Remove from known words' }),
  )

  expect(
    await dialog.findByRole('button', { name: 'Mark as known' }),
  ).toBeEnabled()
  expect(dialog.getByRole('button', { name: 'Undo removal' })).toBeEnabled()
})

it('clears the undo offer when another device has already relearned the word', async () => {
  const user = userEvent.setup()
  const occurrence = '1:1:1'
  const known = new Set([occurrence])
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get('*/qul/english-wbw-translation.json', () => HttpResponse.json({})),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      async ({ request }) => {
        const command: unknown = await request.json()

        if (
          command &&
          typeof command === 'object' &&
          'action' in command &&
          command.action === 'remove'
        ) {
          known.delete(occurrence)

          return HttpResponse.json({
            removalId: '18300000-0000-4000-8000-000000000099',
          })
        }

        return HttpResponse.json({
          results: [
            { occurrence, status: known.has(occurrence) ? 'known' : 'unknown' },
          ],
        })
      },
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1')
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Word details' }),
  )
  await user.click(
    await dialog.findByRole('button', { name: 'Remove from known words' }),
  )
  await dialog.findByRole('button', { name: 'Undo removal' })

  known.add(occurrence)
  window.dispatchEvent(new Event('focus'))

  expect(await dialog.findByText('Known', { exact: true })).toBeVisible()
  expect(
    dialog.queryByRole('button', { name: 'Undo removal' }),
  ).not.toBeInTheDocument()
})

it('shows confirmed page coverage in page controls', async () => {
  const user = userEvent.setup()
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      () =>
        HttpResponse.json({
          results: [{ occurrence: '1:1:1', status: 'known' }],
        }),
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1')
  await screen.findByRole('button', { name: 'بِسۡمِ', description: 'Known' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(screen.getByText('Page coverage: 100% confirmed')).toBeVisible()
})

it('shows unavailable coverage when page status retrieval fails', async () => {
  const user = userEvent.setup()
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      () => new HttpResponse(null, { status: 503 }),
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1')
  await user.click(
    await screen.findByRole('button', { name: 'Show page controls' }),
  )

  expect(await screen.findByText('Page coverage unavailable')).toBeVisible()
})

it('reports unverified occurrences alongside confirmed page coverage', async () => {
  const user = userEvent.setup()
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildCoveragePageResponse),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      () =>
        HttpResponse.json({
          results: [
            { occurrence: '1:1:1', status: 'known' },
            { occurrence: '1:1:2', status: 'unresolved' },
          ],
        }),
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1')
  await screen.findByRole('button', { name: 'بِسۡمِ', description: 'Known' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(
    screen.getByText('Page coverage: 50% confirmed, 1 unverified'),
  ).toBeVisible()
})

it('counts occurrences omitted by the service as unverified', async () => {
  const user = userEvent.setup()
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildCoveragePageResponse),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      () =>
        HttpResponse.json({
          results: [{ occurrence: '1:1:1', status: 'known' }],
        }),
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1')
  await screen.findByRole('button', { name: 'بِسۡمِ', description: 'Known' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(
    screen.getByText('Page coverage: 50% confirmed, 1 unverified'),
  ).toBeVisible()
})

it('reports the unverified count when all page occurrences are unresolved', async () => {
  const user = userEvent.setup()
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildCoveragePageResponse),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      () =>
        HttpResponse.json({
          results: [
            { occurrence: '1:1:1', status: 'unresolved' },
            { occurrence: '1:1:2', status: 'unresolved' },
          ],
        }),
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1')
  await screen.findByRole('button', { name: 'بِسۡمِ' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(
    await screen.findByText('Page coverage unavailable, 2 unverified'),
  ).toBeVisible()
})

it('updates page coverage on navigation and keeps it when highlights are disabled', async () => {
  const user = userEvent.setup()
  arrangeLearningService()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      async ({ request }) => {
        const body: unknown = await request.json()
        if (
          !body ||
          typeof body !== 'object' ||
          !('occurrences' in body) ||
          !Array.isArray(body.occurrences)
        )
          return new HttpResponse(null, { status: 400 })
        return HttpResponse.json({
          results: body.occurrences.map((occurrence: string) => ({
            occurrence,
            status: occurrence === '1:1:1' ? 'known' : 'unknown',
          })),
        })
      },
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1')
  await screen.findByRole('button', { name: 'بِسۡمِ', description: 'Known' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  expect(screen.getByText('Page coverage: 100% confirmed')).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'Highlight known words' }),
  )
  expect(screen.getByText('Page coverage: 100% confirmed')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Next page' }))
  await screen.findByRole('button', { name: 'الم' })

  expect(await screen.findByText('Page coverage: 0% confirmed')).toBeVisible()
})

it('counts selectable canonical occurrences and excludes decorative lines and tokens', async () => {
  const user = userEvent.setup()
  arrangeLearningService()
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
    http.post(
      'https://vocabulary.example/functions/v1/prototype-quran-vocabulary-learning',
      async ({ request }) => {
        expect(await request.json()).toEqual({
          action: 'page',
          occurrences: ['1:1:1', '1:1:2', '1:1:3'],
        })
        return HttpResponse.json({
          results: [
            { occurrence: '1:1:1', status: 'known' },
            { occurrence: '1:1:2', status: 'known' },
            { occurrence: '1:1:3', status: 'unknown' },
          ],
        })
      },
    ),
  )

  renderSignedIn('/quran-vocabulary/?page=1')
  await screen.findByRole('button', { name: 'بِسۡمِ', description: 'Known' })
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(screen.getByText('Page coverage: 67% confirmed')).toBeVisible()
})
