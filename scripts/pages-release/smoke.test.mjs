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

function buildVersePage(status) {
  const { verses, ...page } = buildVersesResponse(status)

  return {
    ...page,
    chapter: 1,
    items: verses.map(({ translationHtml, words, ...verse }) => ({
      ...verse,
      translation: translationHtml,
      words: words.map(({ chapter, verse, ...word }) => word),
    })),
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
  const retired = { error: 'Invalid content request.' }
  const routes = {
    '/quran-reader/v2/chapters': [400, retired],
    '/quran-reader/v2/verses?chapter=1': [400, retired],
    '/quran-reader/v2/search?query=mercy&language=english': [400, retired],
    '/quran-reader/v2/word-details?chapter=1&verse=1&position=1': [
      400,
      retired,
    ],
    '/quran-reader/v2/dictionary/entries?root=كتب': [400, retired],
    '/quran-reader/v2/mufradat/entries?root=رحم': [400, retired],
    '/quran-reader/v2/coverage/lookup?mode=root&query=كتب': [400, retired],
    '/quran-reader/v3/coverage?mode=root&query=كتب': [
      400,
      { code: 'INVALID_QUERY', detail: 'Invalid content request.' },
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
    '/quran-reader/v3/chapters/115/verses': [400, { code: 'INVALID_QUERY' }],
    '/quran-reader/v3/chapters?invalid=1': [400, { code: 'INVALID_QUERY' }],
    ...overrides,
  }
  const v3 = {
    '/v3/chapters': { items: [{ id: 1, verses: 7 }] },
    '/v3/chapters/1/verses?include=words,grammar': buildVersePage(),
    '/v3/search?query=mercy&language=english': {
      status: 'ready',
      items: [],
      coverage: 'limited',
      nextCursor: null,
    },
    '/v3/word-root-coverage?mode=root&query=كتب': {
      mode: 'root',
      root: 'كتب',
      total: 1,
      lane: coverage,
      mufradat: coverage,
    },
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
    http.options(`${functionsUrl}/quran-reader/v3/chapters`, ({ request }) => {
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
        route === '/quran-reader/v3/chapters' &&
        request.headers.get('origin') === 'https://invalid.example'
      ) {
        return new HttpResponse(null, { status: 403 })
      }
      const serverCaller =
        route === '/quran-reader/v3/chapters' &&
        request.headers.get('origin') === null
      if (!serverCaller) assert.equal(request.headers.get('origin'), origin)
      const [status, body] = routes[route]
      const chapter = url.pathname.endsWith('/quran-reader/v3/chapters')

      return HttpResponse.json(body, {
        status,
        headers: {
          ...(!serverCaller && cors),
          ...(chapter && { 'X-Request-Id': crypto.randomUUID() }),
          ...(chapter &&
            !serverCaller && {
              'Access-Control-Expose-Headers': 'X-Request-Id',
            }),
        },
      })
    }),
  )
  server.listen({ onUnhandledFrame: 'error' })
  t.after(() => server.close())

  return Object.keys(routes)
}

for (const [status, label, header] of [
  [200, 'Quran v3 chapters', 'X-Request-Id'],
  [400, 'Quran chapter query rejection', 'Access-Control-Expose-Headers'],
]) {
  test(`fails Reader smoke when the ${status} chapter response lacks ${header}`, async (t) => {
    mockHostedResponsesAndGetRoutes(t)

    const probe = async (url, options) => {
      const response = await fetch(url, options)

      if (
        !url.pathname.endsWith('/v3/chapters') ||
        options.headers.Origin !== origin ||
        response.status !== status
      )
        return response

      const headers = new Headers(response.headers)
      headers.delete(header)

      return new Response(response.body, { headers, status })
    }

    await assert.rejects(
      verifyHostedFunction('quran-reader', publicUrl, probe),
      {
        message: `Hosted smoke failed: ${label}`,
      },
    )
  })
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

test('fails Reader smoke when the retired v2 chapter catalogue still serves chapters', async (t) => {
  mockHostedResponsesAndGetRoutes(t, {
    '/quran-reader/v2/chapters': [200, { chapters: [{ id: 1, verses: 7 }] }],
  })

  await assert.rejects(verifyHostedFunction('quran-reader', publicUrl), {
    message: 'Hosted smoke failed: Retired Quran v2 chapters',
  })
})

test('fails Mushaf smoke when the retired opening-page route still serves a payload', async (t) => {
  mockHostedResponsesAndGetRoutes(t, {
    '/mushaf-reader/page-1': [200, { lines: [] }],
  })

  await assert.rejects(verifyHostedFunction('mushaf-reader', publicUrl), {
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
    'Retired Quran chapters',
    'Retired Quran verses',
    'Retired Lane lookup',
    'Retired Mufradat lookup',
    'Retired Quran v2 chapters',
    'Retired Quran v2 verses',
    'Retired Quran v2 search',
    'Retired Quran v2 word details',
    'Retired Quran v2 coverage',
    'Retired Lane v2 entries',
    'Retired Mufradat v2 entries',
    'Retired Quran v3 coverage',
    'Quran preflight',
    'Quran v3 chapters from server',
    'Quran invalid chapter',
    'Quran disallowed origin',
    'Quran v3 chapters',
    'Quran chapter query rejection',
    'Quran v3 verses and morphology',
    'Quran v3 search',
    'Quran v3 word and root coverage',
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
      ['OPTIONS', '/quran-reader/v3/chapters', origin],
      ['GET', '/quran-reader/v3/chapters', 'https://invalid.example'],
      ['GET', '/quran-reader/v3/chapters', undefined],
    ].sort(),
  )
})

for (const [label, route, response] of [
  [
    'Quran v3 verses and morphology',
    '/quran-reader/v3/chapters/1/verses?include=words,grammar',
    [200, buildVersePage('temporarily_unavailable')],
  ],
  [
    'Lane v3 entries',
    '/quran-reader/v3/dictionaries/lane/entries?root=كتب',
    [200, { items: [] }],
  ],
  [
    'Mufradat v3 entries',
    '/quran-reader/v3/dictionaries/mufradat/entries?root=رحم',
    [200, { status: 'missing' }],
  ],
  [
    'Quran v3 word and root coverage',
    '/quran-reader/v3/word-root-coverage?mode=root&query=كتب',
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
  const fetchProbe = async (url) => {
    if (!url.pathname.endsWith('/prototype-quran-vocabulary-tracker')) {
      return new Response(null, { status: 404 })
    }

    return new Response(JSON.stringify({ code: 'ROUTE_NOT_FOUND' }), {
      status: 404,
      headers: {
        ...cors,
        'Content-Type': 'application/problem+json',
        'Cache-Control': 'no-store',
      },
    })
  }

  await assert.rejects(
    verifyHostedFunction(
      'prototype-quran-vocabulary-tracker',
      publicUrl,
      fetchProbe,
    ),
    { message: 'Hosted smoke failed: Vocabulary library preflight' },
  )
})

test('blocks an account deletion release when the v1 route returns the legacy origin rejection', async () => {
  const fetchProbe = async (url, request) => {
    if (url.pathname.endsWith('/account-deletion'))
      return new Response(JSON.stringify({ code: 'NOT_FOUND' }), {
        status: 404,
        headers: {
          ...cors,
          'Content-Type': 'application/problem+json',
          'Cache-Control': 'no-store',
        },
      })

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
