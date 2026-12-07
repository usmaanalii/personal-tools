import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../server'
import { runPageOneRefresh } from '../../quran-mushaf/run.ts'
import { publishPageOne } from '../../quran-mushaf/publish.ts'
import { refreshPageOne } from '../../quran-mushaf/refresh.ts'
import { buildPageOne } from '../../quran-mushaf/page.ts'

function snapshot(
  resourceGroup: string,
  resourceId: number,
  records: unknown[],
) {
  return {
    resource_group: resourceGroup,
    resource_id: resourceId,
    schema_version: 1,
    records,
  }
}

function pageSources() {
  const counts = [4, 4, 2, 3, 4, 3, 9]
  const arabic = 'كَلِمَةٌ'
  const layout = counts.flatMap((count, row) => {
    const verse = row + 1
    const start = counts.slice(0, row).reduce((sum, words) => sum + words, 0)

    return Array.from({ length: count + 1 }, (_, word) => ({
      record_type: 'mushaf_word',
      page_number: 1,
      line_number: row + 2,
      position_in_page: start + row + word + 1,
      verse_id: verse,
      position_in_verse: word + 1,
      word_id: start + word + 1,
      char_type_name: word < count ? 'word' : 'end',
      text: String.fromCodePoint(0xfc41 + start + row + word),
    }))
  })
  const words = layout.filter((row) => row.char_type_name === 'word')
  const hafs = words.map((row) => ({
    ...row,
    text: arabic,
  }))
  const core = words.map((row) => ({
    record_type: 'word',
    char_type_name: 'word',
    id: row.word_id,
    verse_id: row.verse_id,
    verse_key: `1:${row.verse_id}`,
    position: row.position_in_verse,
    location: `1:${row.verse_id}:${row.position_in_verse}`,
  }))

  return { arabic, layout, words, hafs, core }
}

it('joins all 29 selectable words in page order and retains seven non-selectable verse ends', () => {
  const { arabic, layout, words, hafs, core } = pageSources()

  const page = buildPageOne(
    snapshot('mushafs', 1, [...layout].reverse()),
    snapshot('mushafs', 5, hafs),
    snapshot('quran_core', 1, core),
  )

  const tokens = page.lines.flatMap((line) => line.tokens)

  expect(tokens.filter((token) => token.kind === 'word')).toEqual(
    core.map((word, index) => ({
      kind: 'word',
      reference: word.location,
      glyph: words[index]?.text,
      arabic,
    })),
  )
  expect(tokens.filter((token) => token.kind === 'end')).toEqual(
    layout
      .filter((row) => row.char_type_name === 'end')
      .map((row) => ({
        kind: 'end',
        glyph: row.text,
        verseNumber: row.verse_id,
      })),
  )
})

it('rejects a page with two records claiming the same physical position', () => {
  const { layout, hafs, core } = pageSources()
  const duplicatePosition = layout.map((row) =>
    row.position_in_page === 2 ? { ...row, position_in_page: 1 } : row,
  )

  expect(() =>
    buildPageOne(
      snapshot('mushafs', 1, duplicatePosition),
      snapshot('mushafs', 5, hafs),
      snapshot('quran_core', 1, core),
    ),
  ).toThrow()
})

it('rejects a page whose verse end was replaced by a duplicate selectable word', () => {
  const { layout, words, hafs, core } = pageSources()
  const first = words[0]
  if (!first) throw new Error('Missing first fixture word')
  const replacedEnd = layout.map((row) =>
    row.char_type_name === 'end' && row.verse_id === 1
      ? { ...first, position_in_page: row.position_in_page }
      : row,
  )

  expect(() =>
    buildPageOne(
      snapshot('mushafs', 1, replacedEnd),
      snapshot('mushafs', 5, hafs),
      snapshot('quran_core', 1, core),
    ),
  ).toThrow()
})

const contentBase = 'https://apis.quran.foundation/content/api/v4'
const credentials = { clientId: 'test-client', clientSecret: 'test-secret' }

function retainedFixture() {
  const { layout, hafs, core } = pageSources()
  const layoutSnapshot = snapshot('mushafs', 1, layout)
  const hafsSnapshot = snapshot('mushafs', 5, hafs)
  const coreSnapshot = snapshot('quran_core', 1, core)

  return {
    layoutSnapshot,
    hafsSnapshot,
    coreSnapshot,
    previous: {
      checkpoint: 'previous-checkpoint',
      page: buildPageOne(layoutSnapshot, hafsSnapshot, coreSnapshot),
    },
  }
}

function mockAuth() {
  server.use(
    http.post(
      'https://oauth2.quran.foundation/oauth2/token',
      async ({ request }) => {
        const params = new URLSearchParams(await request.text())

        expect(params.get('scope')).toContain('content.sync.read')

        return HttpResponse.json({
          access_token: 'provider-token',
          expires_in: 3600,
        })
      },
    ),
  )
}

function mockSnapshots({
  layoutSnapshot,
  hafsSnapshot,
  coreSnapshot,
}: ReturnType<typeof retainedFixture>) {
  server.use(
    http.get(`${contentBase}/resources/snapshots/mushafs/1`, () =>
      HttpResponse.json(layoutSnapshot),
    ),
    http.get(`${contentBase}/resources/snapshots/mushafs/5`, () =>
      HttpResponse.json(hafsSnapshot),
    ),
    http.get(`${contentBase}/resources/snapshots/quran_core/1`, () =>
      HttpResponse.json(coreSnapshot),
    ),
  )
}

function completedFeed(checkpoint: string, mutations: unknown[]) {
  return HttpResponse.json({
    sync: { has_more: false, next_sync_token: checkpoint, mutations },
  })
}

function mushafMutation(type: string, resourceId = 5) {
  return { type, resource_group: 'mushafs', resource_id: resourceId }
}

it('builds a retained page and checkpoint from an authorised Content Sync bootstrap', async () => {
  const fixture = retainedFixture()
  const checkpoint = 'bootstrap-checkpoint'

  mockAuth()
  mockSnapshots(fixture)
  server.use(
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      const params = new URL(request.url).searchParams

      expect(params.get('resources')).toBe('mushafs:1,5;quran_core:1')
      expect(params.get('bootstrap')).toBe('true')
      expect(request.headers.get('x-auth-token')).toBe('provider-token')

      return completedFeed(checkpoint, [
        mushafMutation('RESOURCE_CREATE', 1),
        mushafMutation('RESOURCE_CREATE'),
        {
          type: 'RESOURCE_CREATE',
          resource_group: 'quran_core',
          resource_id: 1,
        },
      ])
    }),
  )

  const retained = await refreshPageOne(credentials, null)

  expect(retained).toEqual({ checkpoint, page: fixture.previous.page })
})

it.each([
  ['has no changes', []],
  ['reports only a freshness marker', [mushafMutation('RESOURCE_UPDATE', 1)]],
])(
  'retains the page and advances its checkpoint when the provider %s',
  async (_, mutations) => {
    const { previous } = retainedFixture()
    const checkpoint = 'new-checkpoint'

    mockAuth()
    server.use(
      http.get(`${contentBase}/resources/sync`, ({ request }) => {
        const params = new URL(request.url).searchParams

        expect(params.get('sync_token')).toBe(previous.checkpoint)
        expect(params.get('bootstrap')).toBeNull()

        return completedFeed(checkpoint, mutations)
      }),
    )

    const retained = await refreshPageOne(credentials, previous)

    expect(retained).toEqual({ checkpoint, page: previous.page })
  },
)

it.each([
  ['updates a word', ['ROW_UPDATE']],
  ['invalidates a snapshot', ['RESOURCE_INVALIDATE']],
  ['adds or removes rows', ['ROW_CREATE', 'ROW_DELETE']],
])(
  'rebuilds the retained page before advancing its checkpoint when the provider %s',
  async (_, kinds) => {
    const fixture = retainedFixture()
    const { hafs } = pageSources()
    const checkpoint = 'updated-checkpoint'
    const updatedArabic = 'كَلِمَةً'
    const updatedHafs = hafs.map((row) =>
      row.word_id === 1 ? { ...row, text: updatedArabic } : row,
    )

    mockAuth()
    mockSnapshots({
      ...fixture,
      hafsSnapshot: snapshot('mushafs', 5, updatedHafs),
    })
    server.use(
      http.get(`${contentBase}/resources/sync`, () =>
        completedFeed(
          checkpoint,
          kinds.map((kind) => mushafMutation(kind)),
        ),
      ),
    )

    const retained = await refreshPageOne(credentials, fixture.previous)

    expect(retained.checkpoint).toBe(checkpoint)
    expect(retained.page?.lines[0]?.tokens[0]).toMatchObject({
      kind: 'word',
      reference: '1:1:1',
      arabic: updatedArabic,
    })
  },
)

it('withdraws the retained page when a required provider resource is deleted', async () => {
  const { previous } = retainedFixture()
  const checkpoint = 'withdrawn-checkpoint'

  mockAuth()
  server.use(
    http.get(`${contentBase}/resources/sync`, () =>
      completedFeed(checkpoint, [mushafMutation('RESOURCE_DELETE')]),
    ),
  )

  const retained = await refreshPageOne(credentials, previous)

  expect(retained).toEqual({
    checkpoint,
    page: null,
    unpublished: ['mushafs/5'],
  })
})

it('follows the provider cursor before accepting a completed refresh checkpoint', async () => {
  const { previous } = retainedFixture()
  const checkpoint = 'final-checkpoint'
  const cursor = 'provider-cursor'

  mockAuth()
  server.use(
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (params.get('sync_token') === previous.checkpoint) {
        return HttpResponse.json({
          sync: {
            has_more: true,
            next_page_url: `/api/v4/resources/sync?cursor=${cursor}`,
            next_sync_token: null,
            mutations: [],
          },
        })
      }

      expect(params.get('cursor')).toBe(cursor)

      return completedFeed(checkpoint, [mushafMutation('RESOURCE_DELETE')])
    }),
  )

  const retained = await refreshPageOne(credentials, previous)

  expect(retained).toEqual({
    checkpoint,
    page: null,
    unpublished: ['mushafs/5'],
  })
})

it('publishes the bootstrap projection and checkpoint together from the scheduled worker', async () => {
  const fixture = retainedFixture()
  const checkpoint = 'first-checkpoint'
  const environment = new Map([
    ['SUPABASE_PROJECT_REF', 'abcdefghijklmnopqrst'],
    ['MUSHAF_SUPABASE_SECRET_KEY', 'sb_secret_fixture'],
    ['QF_PRODUCTION_CLIENT_ID', credentials.clientId],
    ['QF_PRODUCTION_CLIENT_SECRET', credentials.clientSecret],
  ])
  const rowUrl = `https://${environment.get('SUPABASE_PROJECT_REF')}.supabase.co/rest/v1/quran_mushaf_page_one`
  const writes: unknown[] = []

  mockAuth()
  mockSnapshots(fixture)
  server.use(
    http.get(`${contentBase}/resources/sync`, () =>
      completedFeed(checkpoint, [
        mushafMutation('RESOURCE_CREATE', 1),
        mushafMutation('RESOURCE_CREATE'),
        {
          type: 'RESOURCE_CREATE',
          resource_group: 'quran_core',
          resource_id: 1,
        },
      ]),
    ),
    http.get(rowUrl, ({ request }) => {
      expect(request.headers.get('apikey')).toBe(
        environment.get('MUSHAF_SUPABASE_SECRET_KEY'),
      )

      return HttpResponse.json({ revision: 0, retained: null })
    }),
    http.patch(rowUrl, async ({ request }) => {
      writes.push(await request.json())

      return HttpResponse.json({ revision: 1 })
    }),
  )

  await runPageOneRefresh((name) => environment.get(name))

  expect(writes).toEqual([
    { revision: 1, retained: { checkpoint, page: fixture.previous.page } },
  ])
})

it('keeps the last publication on a failed poll and advances it when a retry succeeds', async () => {
  const { previous } = retainedFixture()
  const checkpoint = 'recovered-checkpoint'
  const database = {
    url: 'https://test.supabase.co',
    serviceKey: 'server-only-key',
  }
  const rowUrl = `${database.url}/rest/v1/quran_mushaf_page_one`
  const writes: unknown[] = []

  mockAuth()
  server.use(
    http.get(rowUrl, () =>
      HttpResponse.json({ revision: 1, retained: previous }),
    ),
    http.patch(rowUrl, async ({ request }) => {
      writes.push(await request.json())

      return HttpResponse.json({ revision: 2 })
    }),
    http.get(
      `${contentBase}/resources/sync`,
      () => new HttpResponse(null, { status: 503 }),
      { once: true },
    ),
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      const params = new URL(request.url).searchParams

      expect(params.get('sync_token')).toBe(previous.checkpoint)

      return completedFeed(checkpoint, [])
    }),
  )

  await expect(publishPageOne(credentials, database)).rejects.toThrow(
    'Quran Foundation Content Sync returned 503',
  )
  expect(writes).toEqual([])

  await publishPageOne(credentials, database)

  expect(writes).toEqual([
    { revision: 2, retained: { checkpoint, page: previous.page } },
  ])
})

it('rejects a publication that lost a race with another refresh', async () => {
  const { previous } = retainedFixture()
  const database = {
    url: 'https://test.supabase.co',
    serviceKey: 'server-only-key',
  }
  const rowUrl = `${database.url}/rest/v1/quran_mushaf_page_one`

  mockAuth()
  server.use(
    http.get(rowUrl, () =>
      HttpResponse.json({ revision: 4, retained: previous }),
    ),
    http.get(`${contentBase}/resources/sync`, () =>
      completedFeed('racing-checkpoint', []),
    ),
    http.patch(rowUrl, ({ request }) => {
      const revision = new URL(request.url).searchParams.get('revision')

      return revision === 'eq.4'
        ? new HttpResponse(null, { status: 406 })
        : HttpResponse.json({ revision: 5 })
    }),
  )

  await expect(publishPageOne(credentials, database)).rejects.toThrow(
    'Could not publish the Mushaf sync state',
  )
})
