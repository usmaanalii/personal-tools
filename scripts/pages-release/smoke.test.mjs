import assert from 'node:assert/strict'
import test from 'node:test'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { verifyHostedFunction } from './smoke.mjs'

const origin = 'https://usmaanalii.github.io'
const publicUrl = 'https://example.supabase.co'
const functionsUrl = `${publicUrl}/functions/v1`
const cors = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'apikey, content-type',
}

function buildVersesResponse(status = 'available') {
  return {
    verses: Array.from({ length: 7 }, (_, index) => {
      const number = index + 1
      return {
        number,
        arabic: 'بسم',
        translationHtml: 'In the name',
        words: [
          {
            chapter: 1,
            verse: number,
            position: 1,
            arabic: 'بسم',
            meaning: 'In the name',
            transliteration: 'bismi',
            grammar:
              status === 'available'
                ? {
                    status,
                    segments: [
                      {
                        kind: 'stem',
                        arabic: 'اسم',
                        partOfSpeech: 'Noun',
                        root: 'سمو',
                        lemma: 'اسم',
                        features: [],
                      },
                    ],
                  }
                : { status },
          },
        ],
      }
    }),
    translationName: 'Test attribution',
    nextPage: null,
  }
}

function mockHostedResponsesAndGetRoutes(t, overrides = {}) {
  const coverage = { status: 'indexed', count: 1, basis: 'root' }
  const entry = {
    id: 'n1',
    headword: 'كتب',
    root: 'كتب',
    file: 'kataba.xml',
    sourceUrl: `https://github.com/alpheios-project/lan/blob/${'a'.repeat(40)}/db/lexica/ara/lan/kataba.xml`,
    blocks: [
      {
        kind: 'sense',
        label: '',
        runs: [{ text: 'He wrote', lang: 'en', emphasis: false }],
      },
    ],
  }
  const routes = {
    '/quran-reader/v2/chapters': [
      200,
      {
        chapters: [
          {
            id: 1,
            name: 'Al-Fatihah',
            arabic: 'الفاتحة',
            meaning: 'The Opening',
            verses: 7,
            place: 'Meccan',
          },
        ],
      },
    ],
    '/quran-reader/v2/verses?chapter=1': [200, buildVersesResponse()],
    '/quran-reader/v2/dictionary/entries?root=كتب': [
      200,
      {
        entries: [{ id: entry.id, entry }],
        entryIds: [entry.id],
        revision: 'b'.repeat(64),
        nextCursor: null,
      },
    ],
    '/quran-reader/v2/mufradat/entries?root=رحم': [
      200,
      {
        status: 'matched',
        entry: {
          id: 'jk-l1',
          headword: 'رحم',
          startLine: 1,
          endLine: 1,
          raw: 'رحم',
          paragraphs: ['رحم'],
          pages: [],
          sourceUrl: `https://github.com/OpenITI/0525AH/blob/${'c'.repeat(40)}/data/0502RaghibIsbahani/0502RaghibIsbahani.Mufradat/0502RaghibIsbahani.Mufradat.JK001150-ara1#L1-L1`,
        },
      },
    ],
    '/quran-reader/v2/coverage/lookup?mode=root&query=كتب': [
      200,
      {
        mode: 'root',
        root: 'كتب',
        total: 1,
        lane: coverage,
        mufradat: coverage,
      },
    ],
    '/quran-reader/chapters': [400, { error: 'Invalid content request.' }],
    '/quran-reader/verses?chapter=1': [
      400,
      { error: 'Invalid content request.' },
    ],
    '/quran-reader/v2/dictionary?root=كتب': [
      400,
      { error: 'Invalid content request.' },
    ],
    '/quran-reader/v2/mufradat?root=رحم': [
      400,
      { error: 'Invalid content request.' },
    ],
    '/quran-reader/v2/verses?chapter=115': [
      400,
      { error: 'Invalid chapter or page.' },
    ],
    ...overrides,
  }
  const v3 = {
    '/v3/chapters': { items: routes['/quran-reader/v2/chapters'][1].chapters },
    '/v3/chapters/1/verses?include=words,grammar': {
      chapter: 1,
      items: buildVersesResponse().verses.map(
        ({ translationHtml, words, ...verse }) => ({
          ...verse,
          translation: translationHtml,
          words: words.map(({ chapter, verse, ...word }) => word),
        }),
      ),
      translationName: 'Test attribution',
      nextPage: null,
    },
    '/v3/search?query=mercy&language=english': {
      status: 'ready',
      items: [],
      coverage: 'limited',
      nextCursor: null,
    },
    '/v3/coverage?mode=root&query=كتب':
      routes['/quran-reader/v2/coverage/lookup?mode=root&query=كتب'][1],
    '/v3/chapters/1/verses/1/words/1?include=grammar': {
      word: { chapter: 1, verse: 1, position: 1, arabic: 'بسم' },
      grammar: { result: { status: 'available' } },
    },
    '/v3/dictionaries/lane/entries?root=كتب': {
      status: 'available',
      items: [entry],
      nextCursor: null,
    },
    '/v3/dictionaries/mufradat/entries?root=رحم': {
      status: 'available',
      items: [
        { paragraphs: ['رحم'], sourceUrl: 'https://github.com/OpenITI/source' },
      ],
      nextCursor: null,
    },
  }
  Object.assign(
    routes,
    Object.fromEntries(
      Object.entries(v3).map(([path, body]) => [
        `/quran-reader${path}`,
        [200, body],
      ]),
    ),
    overrides,
  )
  const server = setupServer(
    http.options(`${functionsUrl}/quran-reader/v2/chapters`, ({ request }) => {
      assert.equal(request.headers.get('origin'), origin)
      assert.equal(request.headers.get('access-control-request-method'), 'GET')
      assert.equal(
        request.headers.get('access-control-request-headers'),
        'apikey',
      )
      return new HttpResponse(null, { status: 204, headers: cors })
    }),
    http.get(`${functionsUrl}/*`, ({ request }) => {
      const url = new URL(request.url)
      const route = decodeURI(url.href.slice(functionsUrl.length))
      assert.ok(
        Object.hasOwn(routes, route),
        `Unexpected function request ${route}`,
      )
      if (
        route === '/quran-reader/v2/chapters' &&
        request.headers.get('origin') === 'https://invalid.example'
      ) {
        return new HttpResponse(null, { status: 403 })
      }
      const serverCaller =
        route === '/quran-reader/v2/chapters' &&
        request.headers.get('origin') === null
      if (!serverCaller) assert.equal(request.headers.get('origin'), origin)
      const [status, body] = routes[route]
      return HttpResponse.json(body, {
        status,
        headers: serverCaller ? {} : cors,
      })
    }),
  )
  server.listen({ onUnhandledFrame: 'error' })
  t.after(() => server.close())

  return Object.keys(routes)
}

test('fails Reader smoke when a retired chapter route still serves its old response', async (t) => {
  mockHostedResponsesAndGetRoutes(t, {
    '/quran-reader/chapters': [
      200,
      { chapters: [{ id: 1, name_simple: 'Al-Fatihah' }] },
    ],
  })

  await assert.rejects(verifyHostedFunction('quran-reader', publicUrl), {
    message: 'Hosted smoke failed: Retired Quran chapters',
  })
})

test('fails Mushaf smoke when the retired opening-page route still serves a payload', async (t) => {
  mockHostedResponsesAndGetRoutes(t, {
    '/quran-com-mushaf/page-1': [200, { lines: [] }],
  })

  await assert.rejects(verifyHostedFunction('quran-com-mushaf', publicUrl), {
    message: 'Hosted smoke failed: Retired Mushaf opening page',
  })
})

test('records and requests only the Quran reader checks against the configured Supabase project', async (t) => {
  const routes = mockHostedResponsesAndGetRoutes(t)
  const fetchProbe = t.mock.fn((url, options) => fetch(url, options))

  const checks = await verifyHostedFunction(
    'quran-reader',
    publicUrl,
    fetchProbe,
  )

  const readerChecks = [
    'Quran preflight',
    'Quran v2 chapters',
    'Quran v2 chapters from server',
    'Quran v2 verses and morphology',
    'Lane dictionary entries',
    'Mufradat dictionary entries',
    'Quran coverage index',
    'Retired Quran chapters',
    'Retired Quran verses',
    'Retired Lane lookup',
    'Retired Mufradat lookup',
    'Quran invalid chapter',
    'Quran disallowed origin',
    'Quran v3 chapters',
    'Quran v3 verses and morphology',
    'Quran v3 search',
    'Quran v3 coverage',
    'Quran v3 word occurrence',
    'Lane v3 entries',
    'Mufradat v3 entries',
  ]
  assert.deepEqual(checks, readerChecks)
  const requests = fetchProbe.mock.calls.map(
    ({ arguments: [url, options] }) => [
      options.method,
      decodeURI(url.href.slice(functionsUrl.length)),
      options.headers.Origin,
    ],
  )
  assert.deepEqual(
    requests.sort(),
    [
      ...routes.map((route) => ['GET', route, origin]),
      ['OPTIONS', '/quran-reader/v2/chapters', origin],
      ['GET', '/quran-reader/v2/chapters', 'https://invalid.example'],
      ['GET', '/quran-reader/v2/chapters', undefined],
    ].sort(),
  )
})

for (const [label, route, response] of [
  [
    'Quran v2 verses and morphology',
    '/quran-reader/v2/verses?chapter=1',
    [200, buildVersesResponse('temporarily_unavailable')],
  ],
  [
    'Lane dictionary entries',
    '/quran-reader/v2/dictionary/entries?root=كتب',
    [200, { entries: [] }],
  ],
  [
    'Mufradat dictionary entries',
    '/quran-reader/v2/mufradat/entries?root=رحم',
    [200, { status: 'missing' }],
  ],
  [
    'Quran coverage index',
    '/quran-reader/v2/coverage/lookup?mode=root&query=كتب',
    [503, { error: 'Coverage lookup temporarily unavailable.' }],
  ],
]) {
  test(`fails hosted smoke when the ${label} probe fails`, async (t) => {
    mockHostedResponsesAndGetRoutes(t, { [route]: response })
    await assert.rejects(verifyHostedFunction('quran-reader', publicUrl), {
      message: `Hosted smoke failed: ${label}`,
    })
  })
}

test('blocks publication when the v3 verse route serves the v2 response', async (t) => {
  mockHostedResponsesAndGetRoutes(t, {
    '/quran-reader/v3/chapters/1/verses?include=words,grammar': [
      200,
      buildVersesResponse(),
    ],
  })

  await assert.rejects(verifyHostedFunction('quran-reader', publicUrl), {
    message: 'Hosted smoke failed: Quran v3 verses and morphology',
  })
})

test('blocks a vocabulary release when the hosted learned-words route is absent', async () => {
  const fetchProbe = async (url, { method }) => {
    if (!url.pathname.endsWith('/prototype-quran-vocabulary-learning')) {
      return new Response(null, { status: 404 })
    }

    const headers = { ...cors, 'Access-Control-Allow-Methods': 'POST, OPTIONS' }

    return method === 'OPTIONS'
      ? new Response(null, { headers, status: 204 })
      : Response.json({ error: 'sign_in_required' }, { headers, status: 401 })
  }

  await assert.rejects(
    verifyHostedFunction(
      'prototype-quran-vocabulary-learning',
      publicUrl,
      fetchProbe,
    ),
    { message: 'Hosted smoke failed: Vocabulary library preflight' },
  )
})

test('blocks an account deletion release when the v1 route returns the legacy origin rejection', async () => {
  const fetchProbe = async (url, request) => {
    assert.match(
      url.pathname,
      /^\/functions\/v1\/account-deletion\/v1\/intents/,
    )
    assert.equal(request.method, 'OPTIONS')

    return request.headers.Origin === origin
      ? new Response(null, {
          status: 204,
          headers: {
            ...cors,
            'Access-Control-Allow-Methods': 'POST',
            'Cache-Control': 'no-store',
          },
        })
      : new Response(null, {
          status: 403,
          headers: { 'Cache-Control': 'no-store' },
        })
  }

  await assert.rejects(
    verifyHostedFunction('account-deletion', publicUrl, fetchProbe),
    { message: 'Hosted smoke failed: Account deletion v1 origin policy' },
  )
})
