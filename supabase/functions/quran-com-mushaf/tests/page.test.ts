import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { runMushafRefresh } from '../run.ts'
import { publishMushafEdition, publishPageOne } from '../publish.ts'
import { refreshPageOne } from '../refresh.ts'
import { buildMushafEdition, buildMushafPages, buildPageOne } from '../page.ts'

function buildSnapshot(
  { resourceGroup, resourceId }: { resourceGroup: string; resourceId: number },
  records: unknown[],
) {
  return {
    resource_group: resourceGroup,
    resource_id: resourceId,
    schema_version: 1,
    records,
  }
}

function buildPageSources() {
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
  const { arabic, layout, words, hafs, core } = buildPageSources()

  const page = buildPageOne(
    buildSnapshot(
      { resourceGroup: 'mushafs', resourceId: 1 },
      [...layout].reverse(),
    ),
    buildSnapshot({ resourceGroup: 'mushafs', resourceId: 5 }, hafs),
    buildSnapshot({ resourceGroup: 'quran_core', resourceId: 1 }, core),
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
  const { layout, hafs, core } = buildPageSources()
  const duplicatePosition = layout.map((row) =>
    row.position_in_page === 2 ? { ...row, position_in_page: 1 } : row,
  )

  expect(() =>
    buildPageOne(
      buildSnapshot(
        { resourceGroup: 'mushafs', resourceId: 1 },
        duplicatePosition,
      ),
      buildSnapshot({ resourceGroup: 'mushafs', resourceId: 5 }, hafs),
      buildSnapshot({ resourceGroup: 'quran_core', resourceId: 1 }, core),
    ),
  ).toThrow()
})

it('rejects a page whose verse end was replaced by a duplicate selectable word', () => {
  const { layout, words, hafs, core } = buildPageSources()
  const first = words[0]
  if (!first) throw new Error('Missing first fixture word')
  const replacedEnd = layout.map((row) =>
    row.char_type_name === 'end' && row.verse_id === 1
      ? { ...first, position_in_page: row.position_in_page }
      : row,
  )

  expect(() =>
    buildPageOne(
      buildSnapshot({ resourceGroup: 'mushafs', resourceId: 1 }, replacedEnd),
      buildSnapshot({ resourceGroup: 'mushafs', resourceId: 5 }, hafs),
      buildSnapshot({ resourceGroup: 'quran_core', resourceId: 1 }, core),
    ),
  ).toThrow()
})

it('keeps a dense page word and its verse-end marker on their source lines', () => {
  const page = 302
  const reference = '18:75:1'
  const glyph = '\uFC41 \uFC42'
  const arabic = 'كَلِمَةٌ'
  const word = {
    record_type: 'mushaf_word',
    page_number: page,
    line_number: 2,
    position_in_page: 1,
    verse_id: 2215,
    position_in_verse: 1,
    word_id: 32_000,
    char_type_name: 'word',
    text: glyph,
  }
  const end = {
    ...word,
    line_number: 3,
    position_in_page: 2,
    position_in_verse: 2,
    word_id: word.word_id + 1,
    char_type_name: 'end',
    text: '\uFC43',
  }

  const pages = buildMushafPages(
    buildSnapshot({ resourceGroup: 'mushafs', resourceId: 1 }, [end, word]),
    buildSnapshot({ resourceGroup: 'mushafs', resourceId: 5 }, [
      { ...word, text: arabic },
    ]),
    buildSnapshot({ resourceGroup: 'quran_core', resourceId: 1 }, [
      {
        record_type: 'word',
        char_type_name: 'word',
        id: word.word_id,
        verse_id: word.verse_id,
        verse_key: '18:75',
        position: 1,
        location: reference,
      },
    ]),
  )

  expect(pages).toEqual([
    {
      number: page,
      lines: [
        {
          number: word.line_number,
          tokens: [{ kind: 'word', reference, glyph, arabic }],
        },
        {
          number: end.line_number,
          tokens: [{ kind: 'end', glyph: end.text, verseNumber: end.verse_id }],
        },
      ],
    },
  ])
})

const contentBase = 'https://apis.quran.foundation/content/api/v4'
const credentials = { clientId: 'test-client', clientSecret: 'test-secret' }

function buildRetainedFixture() {
  const { layout, hafs, core } = buildPageSources()
  const layoutSnapshot = buildSnapshot(
    { resourceGroup: 'mushafs', resourceId: 1 },
    layout,
  )
  const hafsSnapshot = buildSnapshot(
    { resourceGroup: 'mushafs', resourceId: 5 },
    hafs,
  )
  const coreSnapshot = buildSnapshot(
    { resourceGroup: 'quran_core', resourceId: 1 },
    core,
  )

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

function buildEditionFixture() {
  const opening = buildPageSources()
  const arabicName = 'النساء'
  const other = Array.from({ length: 603 }, (_, index) => {
    const page = index + 2
    const first = page === 2 ? 3 : page === 77 ? 2 : 1
    const last = page === 2 ? 8 : page === 76 ? 14 : 15

    return Array.from({ length: last - first + 1 }, (_, offset) => {
      const line = first + offset
      const id = page * 100 + line
      const startsChapter = offset === 0 && (page === 2 || page === 77)
      const verseId = startsChapter ? id : id + 200_000
      const reference = startsChapter ? (page === 2 ? '2:1' : '4:1') : `3:${id}`

      return { page, line, id, offset, verseId, reference }
    })
  }).flat()
  const layout = other.map(({ page, line, id, offset, verseId }) => ({
    record_type: 'mushaf_word',
    page_number: page,
    line_number: line,
    word_id: id,
    verse_id: verseId,
    position_in_page: offset + 1,
    position_in_verse: 1,
    char_type_name: 'word',
    text: '\uFC41',
  }))
  const core = other.map(({ id, verseId, reference }) => ({
    record_type: 'word',
    id,
    verse_id: verseId,
    verse_key: reference,
    position: 1,
    location: `${reference}:1`,
    char_type_name: 'word',
  }))

  return {
    arabicName,
    layoutSnapshot: buildSnapshot({ resourceGroup: 'mushafs', resourceId: 1 }, [
      ...opening.layout,
      ...layout,
    ]),
    hafsSnapshot: buildSnapshot({ resourceGroup: 'mushafs', resourceId: 5 }, [
      ...opening.hafs,
      ...layout.map((row) => ({ ...row, text: opening.arabic })),
    ]),
    coreSnapshot: buildSnapshot(
      { resourceGroup: 'quran_core', resourceId: 1 },
      [
        ...opening.core,
        ...core,
        {
          record_type: 'chapter',
          chapter_number: 1,
          name_arabic: 'الفاتحة',
          bismillah_pre: false,
        },
        {
          record_type: 'chapter',
          chapter_number: 2,
          name_arabic: 'البقرة',
          bismillah_pre: true,
        },
        {
          record_type: 'chapter',
          chapter_number: 4,
          name_arabic: arabicName,
          bismillah_pre: true,
        },
      ],
    ),
  }
}

it('rejects an incomplete set of pages as a full Mushaf edition', () => {
  const { layoutSnapshot, hafsSnapshot, coreSnapshot } = buildRetainedFixture()

  expect(() =>
    buildMushafEdition(layoutSnapshot, hafsSnapshot, coreSnapshot),
  ).toThrow('Quran Foundation Mushaf must cover all 604 pages')
})

it('rejects 604 populated pages when a canonical word is missing from the layout', () => {
  const { layoutSnapshot, hafsSnapshot, coreSnapshot } = buildEditionFixture()
  const omitted = {
    record_type: 'word',
    char_type_name: 'word',
    id: 999_999,
    verse_id: 999_999,
    verse_key: '114:6',
    position: 1,
    location: '114:6:1',
  }

  expect(() =>
    buildMushafEdition(layoutSnapshot, hafsSnapshot, {
      ...coreSnapshot,
      records: [...coreSnapshot.records, omitted],
    }),
  ).toThrow('Incomplete Quran Foundation word identities')
})

it('keeps a chapter heading and basmallah in their source slots across a page break', () => {
  const { layoutSnapshot, hafsSnapshot, coreSnapshot, arabicName } =
    buildEditionFixture()

  const edition = buildMushafEdition(layoutSnapshot, hafsSnapshot, coreSnapshot)
  const [before, after] = edition.slice(75, 77)

  expect(before?.decorations).toEqual([
    { number: 15, kind: 'heading', arabic: arabicName },
  ])
  expect(after?.decorations).toEqual([{ number: 1, kind: 'basmallah' }])
})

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
}: Pick<
  ReturnType<typeof buildRetainedFixture>,
  'layoutSnapshot' | 'hafsSnapshot' | 'coreSnapshot'
>) {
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

function buildCompletedFeedResponse(checkpoint: string, mutations: unknown[]) {
  return HttpResponse.json({
    sync: { has_more: false, next_sync_token: checkpoint, mutations },
  })
}

function buildMushafMutation(type: string, resourceId = 5) {
  return { type, resource_group: 'mushafs', resource_id: resourceId }
}

it('sends all pages and the bootstrap checkpoint in one publication request', async () => {
  const checkpoint = 'edition-bootstrap'
  const url = 'https://database.example'
  const publishes: unknown[] = []

  mockAuth()
  mockSnapshots(buildEditionFixture())
  server.use(
    http.get(`${contentBase}/resources/sync`, () =>
      buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_CREATE', 1),
        buildMushafMutation('RESOURCE_CREATE'),
        {
          type: 'RESOURCE_CREATE',
          resource_group: 'quran_core',
          resource_id: 1,
        },
      ]),
    ),
    http.get(`${url}/rest/v1/quran_mushaf_edition`, () =>
      HttpResponse.json({ revision: 0, checkpoint: null, unpublished: [] }),
    ),
    http.post(
      `${url}/rest/v1/rpc/quran_mushaf_publish_edition`,
      async ({ request }) => {
        publishes.push(await request.json())

        return new HttpResponse(null, { status: 204 })
      },
    ),
  )

  await publishMushafEdition(credentials, { url, serviceKey: 'service-key' })

  expect(publishes).toEqual([
    {
      expected_revision: 0,
      next_checkpoint: checkpoint,
      next_pages: Array.from({ length: 604 }, (_, index) =>
        expect.objectContaining({ number: index + 1 }),
      ),
      next_unpublished: [],
    },
  ])
})

it('builds a retained page and checkpoint from an authorised Content Sync bootstrap', async () => {
  const fixture = buildRetainedFixture()
  const checkpoint = 'bootstrap-checkpoint'

  mockAuth()
  mockSnapshots(fixture)
  server.use(
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      const params = new URL(request.url).searchParams

      expect(params.get('resources')).toBe('mushafs:1,5;quran_core:1')
      expect(params.get('bootstrap')).toBe('true')
      expect(request.headers.get('x-auth-token')).toBe('provider-token')

      return buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_CREATE', 1),
        buildMushafMutation('RESOURCE_CREATE'),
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
  [
    'reports only a freshness marker',
    [buildMushafMutation('RESOURCE_UPDATE', 1)],
  ],
])(
  'retains the page and advances its checkpoint when the provider %s',
  async (_, mutations) => {
    const { previous } = buildRetainedFixture()
    const checkpoint = 'new-checkpoint'

    mockAuth()
    server.use(
      http.get(`${contentBase}/resources/sync`, ({ request }) => {
        const params = new URL(request.url).searchParams

        expect(params.get('sync_token')).toBe(previous.checkpoint)
        expect(params.get('bootstrap')).toBeNull()

        return buildCompletedFeedResponse(checkpoint, mutations)
      }),
    )

    const retained = await refreshPageOne(credentials, previous)

    expect(retained).toEqual({ checkpoint, page: previous.page })
  },
)

it.each([
  ['updates a word', ['ROW_UPDATE']],
  ['invalidates a snapshot', ['RESOURCE_INVALIDATE']],
  ['reports a row creation and deletion', ['ROW_CREATE', 'ROW_DELETE']],
])(
  'returns an updated word and checkpoint when the provider %s',
  async (_, kinds) => {
    const fixture = buildRetainedFixture()
    const { hafs } = buildPageSources()
    const checkpoint = 'updated-checkpoint'
    const updatedArabic = 'كَلِمَةً'
    const updatedHafs = hafs.map((row) =>
      row.word_id === 1 ? { ...row, text: updatedArabic } : row,
    )

    mockAuth()
    mockSnapshots({
      ...fixture,
      hafsSnapshot: buildSnapshot(
        { resourceGroup: 'mushafs', resourceId: 5 },
        updatedHafs,
      ),
    })
    server.use(
      http.get(`${contentBase}/resources/sync`, () =>
        buildCompletedFeedResponse(
          checkpoint,
          kinds.map((kind) => buildMushafMutation(kind)),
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
  const { previous } = buildRetainedFixture()
  const checkpoint = 'withdrawn-checkpoint'

  mockAuth()
  server.use(
    http.get(`${contentBase}/resources/sync`, () =>
      buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_DELETE'),
      ]),
    ),
  )

  const retained = await refreshPageOne(credentials, previous)

  expect(retained).toEqual({
    checkpoint,
    page: null,
    unpublished: ['mushafs/5'],
  })
})

it('returns the page and a new bootstrap checkpoint when the previous checkpoint expires', async () => {
  const fixture = buildRetainedFixture()
  const checkpoint = 'bootstrap-after-expiration'

  mockAuth()
  mockSnapshots(fixture)
  server.use(
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (params.get('sync_token') === fixture.previous.checkpoint) {
        return new HttpResponse(null, { status: 410 })
      }

      expect(params.get('bootstrap')).toBe('true')

      return buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_CREATE', 1),
        buildMushafMutation('RESOURCE_CREATE'),
        {
          type: 'RESOURCE_CREATE',
          resource_group: 'quran_core',
          resource_id: 1,
        },
      ])
    }),
  )

  const retained = await refreshPageOne(credentials, fixture.previous)

  expect(retained).toEqual({ page: fixture.previous.page, checkpoint })
})

it('follows the provider cursor before accepting a completed refresh checkpoint', async () => {
  const { previous } = buildRetainedFixture()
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

      return buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_DELETE'),
      ])
    }),
  )

  const retained = await refreshPageOne(credentials, previous)

  expect(retained).toEqual({
    checkpoint,
    page: null,
    unpublished: ['mushafs/5'],
  })
})

it('sends the bootstrap page and checkpoint in one write from the scheduled worker', async () => {
  const fixture = buildRetainedFixture()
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
      buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_CREATE', 1),
        buildMushafMutation('RESOURCE_CREATE'),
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

  await runMushafRefresh((name) => environment.get(name))

  expect(writes).toEqual([
    { revision: 1, retained: { checkpoint, page: fixture.previous.page } },
  ])
})

it('sends an edition checkpoint update with no replacement pages after an unchanged sync', async () => {
  const project = 'abcdefghijklmnopqrst'
  const rest = `https://${project}.supabase.co/rest/v1`
  const checkpoint = 'next-edition-checkpoint'
  const previous = 'earlier-edition-checkpoint'
  const environment = new Map([
    ['SUPABASE_PROJECT_REF', project],
    ['MUSHAF_SUPABASE_SECRET_KEY', 'sb_secret_fixture'],
    ['QF_PRODUCTION_CLIENT_ID', credentials.clientId],
    ['QF_PRODUCTION_CLIENT_SECRET', credentials.clientSecret],
    ['MUSHAF_SYNC_EDITION', 'full'],
  ])
  const writes: unknown[] = []

  mockAuth()
  server.use(
    http.get(`${rest}/quran_mushaf_edition`, () =>
      HttpResponse.json({ revision: 3, checkpoint: previous, unpublished: [] }),
    ),
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      expect(new URL(request.url).searchParams.get('sync_token')).toBe(previous)

      return buildCompletedFeedResponse(checkpoint, [])
    }),
    http.post(
      `${rest}/rpc/quran_mushaf_publish_edition`,
      async ({ request }) => {
        writes.push(await request.json())

        return new HttpResponse(null, { status: 204 })
      },
    ),
  )

  await runMushafRefresh((name) => environment.get(name))

  expect(writes).toEqual([
    {
      expected_revision: 3,
      next_checkpoint: checkpoint,
      next_pages: null,
      next_unpublished: [],
    },
  ])
})

it('requests a fresh bootstrap for an operator-initiated edition rebuild', async () => {
  const project = 'abcdefghijklmnopqrst'
  const rest = `https://${project}.supabase.co/rest/v1`
  const environment = new Map([
    ['SUPABASE_PROJECT_REF', project],
    ['MUSHAF_SUPABASE_SECRET_KEY', 'sb_secret_fixture'],
    ['QF_PRODUCTION_CLIENT_ID', credentials.clientId],
    ['QF_PRODUCTION_CLIENT_SECRET', credentials.clientSecret],
    ['MUSHAF_SYNC_EDITION', 'full'],
    ['MUSHAF_REBUILD_EDITION', 'true'],
  ])

  mockAuth()
  mockSnapshots(buildEditionFixture())
  server.use(
    http.get(`${rest}/quran_mushaf_edition`, () =>
      HttpResponse.json({
        revision: 4,
        checkpoint: 'active-edition',
        unpublished: [],
      }),
    ),
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      expect(new URL(request.url).searchParams.get('bootstrap')).toBe('true')

      return buildCompletedFeedResponse('rebuilt-edition', [
        buildMushafMutation('RESOURCE_CREATE', 1),
        buildMushafMutation('RESOURCE_CREATE'),
        {
          type: 'RESOURCE_CREATE',
          resource_group: 'quran_core',
          resource_id: 1,
        },
      ])
    }),
    http.post(
      `${rest}/rpc/quran_mushaf_publish_edition`,
      async ({ request }) => {
        expect(await request.json()).toMatchObject({
          expected_revision: 4,
          next_checkpoint: 'rebuilt-edition',
        })

        return new HttpResponse(null, { status: 204 })
      },
    ),
  )

  await runMushafRefresh((name) => environment.get(name))
})

it('writes the previous page with a new checkpoint only when the retry succeeds', async () => {
  const { previous } = buildRetainedFixture()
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

      return buildCompletedFeedResponse(checkpoint, [])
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

it('rejects publication when the database returns 406', async () => {
  const { previous } = buildRetainedFixture()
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
      buildCompletedFeedResponse('racing-checkpoint', []),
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
