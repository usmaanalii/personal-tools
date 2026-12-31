const origin = 'https://usmaanalii.github.io'

function hasExposedRequestId(headers) {
  const exposed = headers.get('Access-Control-Expose-Headers')
  const id = headers.get('X-Request-Id')

  return (
    /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(
      id,
    ) &&
    exposed
      ?.toLowerCase()
      .split(/\s*,\s*/)
      .includes('x-request-id')
  )
}

export async function verifyHostedFunction(
  slug,
  publicUrl,
  fetchResponse = fetch,
) {
  const passedChecks = []
  async function check(
    label,
    path,
    {
      status = 200,
      method = 'GET',
      checkBody,
      checkHeaders,
      requestOrigin = origin,
      preflightMethod = 'GET',
      privateResponse = false,
    } = {},
  ) {
    try {
      const response = await fetchResponse(
        new URL(`/functions/v1/${slug}${path}`, publicUrl),
        {
          method,
          headers: {
            ...(requestOrigin !== null && { Origin: requestOrigin }),
            ...(method === 'OPTIONS' && {
              'Access-Control-Request-Method': preflightMethod,
              'Access-Control-Request-Headers': 'apikey',
            }),
          },
          signal: AbortSignal.timeout(20_000),
          redirect: 'error',
        },
      )
      if (
        response.status !== status ||
        (checkHeaders && !checkHeaders(response.headers)) ||
        response.headers.get('Access-Control-Allow-Origin') !==
          (requestOrigin === origin ? origin : null) ||
        (privateResponse &&
          response.headers.get('Cache-Control') !== 'no-store') ||
        (privateResponse &&
          status !== 204 &&
          !response.headers
            .get('Content-Type')
            ?.startsWith('application/problem+json')) ||
        (method === 'OPTIONS' &&
          status === 204 &&
          (!response.headers
            .get('Access-Control-Allow-Methods')
            ?.includes(preflightMethod) ||
            !response.headers
              .get('Access-Control-Allow-Headers')
              ?.toLowerCase()
              .includes('apikey'))) ||
        (checkBody && !checkBody(await response.json()))
      ) {
        throw new Error('Unexpected hosted response')
      }
    } catch {
      throw new Error(`Hosted smoke failed: ${label}`)
    }
    passedChecks.push(label)
  }

  if (slug === 'prototype-quran-vocabulary-tracker') {
    await check('Retired vocabulary root', '', {
      method: 'POST',
      status: 404,
      privateResponse: true,
      checkBody: (data) => data?.code === 'ROUTE_NOT_FOUND',
    })

    const prefix = '/v1/me/learned-words'
    const removal = '/1:1:1/removals'
    const receipt = '00000000-0000-4000-8000-000000000001'
    const routes = [
      ['library', 'GET', ''],
      ['status', 'POST', '/status'],
      ['learn', 'PUT', '/1:1:1'],
      ['remove', 'POST', removal],
      ['undo', 'POST', `${removal}/${receipt}/undo`],
    ]

    for (const [operation, method, suffix] of routes) {
      await check(`Vocabulary ${operation} preflight`, prefix + suffix, {
        method: 'OPTIONS',
        preflightMethod: method,
        status: 204,
        privateResponse: true,
      })
      await check(`Vocabulary ${operation} authentication`, prefix + suffix, {
        method,
        status: 401,
        privateResponse: true,
        checkBody: (data) =>
          data?.type === 'about:blank' &&
          data?.status === 401 &&
          data?.code === 'AUTHENTICATION_REQUIRED',
      })
    }

    return passedChecks
  }

  if (slug === 'account-deletion') {
    await check('Retired account deletion root', '', {
      method: 'OPTIONS',
      preflightMethod: 'POST',
      status: 404,
      privateResponse: true,
      checkBody: (data) => data?.code === 'NOT_FOUND',
    })
    const intents = '/v1/intents'
    await check('Account deletion v1 preflight', intents, {
      method: 'OPTIONS',
      preflightMethod: 'POST',
      status: 204,
      privateResponse: true,
    })
    await check('Account deletion v1 origin policy', intents, {
      method: 'OPTIONS',
      preflightMethod: 'POST',
      requestOrigin: 'https://invalid.example',
      status: 403,
      privateResponse: true,
      checkBody: (data) =>
        data?.type === 'about:blank' &&
        data?.status === 403 &&
        data?.code === 'ORIGIN_NOT_ALLOWED',
    })

    return passedChecks
  }

  if (slug === 'mushaf-reader') {
    await check('Retired Mushaf opening page', '/page-1', {
      status: 404,
      checkBody: (data) => data?.error === 'Mushaf page not found.',
    })
    await check('Numbered Mushaf opening page', '/pages/1', {
      checkBody: (data) =>
        data?.number === 1 &&
        /^[A-Za-z0-9+/]{43}=$/.test(data.fontSha256) &&
        data.lines?.some(({ tokens }) =>
          tokens.some(
            ({ kind, reference, glyph }) =>
              kind === 'word' && reference === '1:1:1' && glyph,
          ),
        ),
    })

    return passedChecks
  }

  if (slug !== 'quran-reader') return passedChecks

  for (const [label, path] of [
    ['Quran chapters', '/chapters'],
    ['Quran verses', '/verses?chapter=1'],
    ['Lane lookup', '/v2/dictionary?root=كتب'],
    ['Mufradat lookup', '/v2/mufradat?root=رحم'],
    ['Quran v2 chapters', '/v2/chapters'],
    ['Quran v2 verses', '/v2/verses?chapter=1'],
    ['Quran v2 search', '/v2/search?query=mercy&language=english'],
    ['Quran v2 word details', '/v2/word-details?chapter=1&verse=1&position=1'],
    ['Quran v2 coverage', '/v2/coverage/lookup?mode=root&query=كتب'],
    ['Lane v2 entries', '/v2/dictionary/entries?root=كتب'],
    ['Mufradat v2 entries', '/v2/mufradat/entries?root=رحم'],
  ]) {
    await check(`Retired ${label}`, path, {
      status: 400,
      checkBody: (data) => data?.error === 'Invalid content request.',
    })
  }
  await check('Retired Quran v3 coverage', '/v3/coverage?mode=root&query=كتب', {
    status: 400,
    checkBody: (data) =>
      data?.code === 'INVALID_QUERY' &&
      data.detail === 'Invalid content request.',
  })
  await check('Quran preflight', '/v3/chapters', {
    method: 'OPTIONS',
    status: 204,
  })
  const hasOpeningChapter = ({ items }) =>
    items?.some((chapter) => chapter.id === 1 && chapter.verses === 7)
  await check('Quran v3 chapters from server', '/v3/chapters', {
    requestOrigin: null,
    checkBody: hasOpeningChapter,
  })
  await check('Quran invalid chapter', '/v3/chapters/115/verses', {
    status: 400,
    checkBody: (data) => data?.code === 'INVALID_QUERY',
  })
  await check('Quran disallowed origin', '/v3/chapters', {
    status: 403,
    requestOrigin: 'https://invalid.example',
  })
  await check('Quran v3 chapters', '/v3/chapters', {
    checkHeaders: hasExposedRequestId,
    checkBody: hasOpeningChapter,
  })
  await check('Quran chapter query rejection', '/v3/chapters?invalid=1', {
    checkHeaders: hasExposedRequestId,
    status: 400,
    checkBody: (data) => data?.code === 'INVALID_QUERY',
  })
  await check(
    'Quran v3 verses and morphology',
    '/v3/chapters/1/verses?include=words,grammar',
    {
      checkBody: (data) =>
        data.chapter === 1 &&
        Boolean(data.translationName) &&
        data.nextPage === null &&
        data.items?.length === 7 &&
        data.items.every(
          (verse, index) =>
            verse.number === index + 1 && verse.arabic && verse.translation,
        ) &&
        data.items[0].words?.some(
          (word) =>
            word.position === 1 &&
            !Object.hasOwn(word, 'chapter') &&
            !Object.hasOwn(word, 'verse') &&
            word.grammar?.status === 'available' &&
            word.grammar.segments?.length > 0,
        ),
    },
  )
  await check('Quran v3 search', '/v3/search?query=mercy&language=english', {
    checkBody: (data) =>
      data.status === 'ready' &&
      Array.isArray(data.items) &&
      (data.nextCursor === null || typeof data.nextCursor === 'string'),
  })
  await check(
    'Quran v3 word and root coverage',
    '/v3/word-root-coverage?mode=root&query=كتب',
    {
      checkBody: (data) =>
        data.mode === 'root' && data.root === 'كتب' && data.total > 0,
    },
  )
  await check(
    'Quran v3 word occurrence',
    '/v3/chapters/1/verses/1/words/1?include=grammar',
    {
      checkBody: ({ word, grammar }) =>
        word?.chapter === 1 &&
        word.verse === 1 &&
        word.position === 1 &&
        Boolean(word.arabic) &&
        grammar?.result?.status === 'available',
    },
  )
  await check('Lane v3 entries', '/v3/dictionaries/lane/entries?root=كتب', {
    checkBody: ({ items }) => items?.some((entry) => entry.blocks?.length > 0),
  })
  await check(
    'Mufradat v3 entries',
    '/v3/dictionaries/mufradat/entries?root=رحم',
    {
      checkBody: ({ items }) =>
        items?.some((entry) => entry.paragraphs?.length > 0 && entry.sourceUrl),
    },
  )
  return passedChecks
}
