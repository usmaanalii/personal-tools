const origin = 'https://usmaanalii.github.io'

export async function verifyHostedBackend(publicUrl, fetchResponse = fetch) {
  const passed = []
  async function check(
    label,
    path,
    { status = 200, method = 'GET', body, requestOrigin = origin } = {},
  ) {
    try {
      const response = await fetchResponse(
        new URL(`/functions/v1${path}`, publicUrl),
        {
          method,
          headers: {
            ...(requestOrigin !== null && { Origin: requestOrigin }),
            ...(method === 'OPTIONS' && {
              'Access-Control-Request-Method': 'GET',
              'Access-Control-Request-Headers': 'apikey',
            }),
          },
          signal: AbortSignal.timeout(20_000),
          redirect: 'error',
        },
      )
      if (
        response.status !== status ||
        response.headers.get('Access-Control-Allow-Origin') !==
          (requestOrigin === origin ? origin : null) ||
        (method === 'OPTIONS' &&
          (!response.headers
            .get('Access-Control-Allow-Methods')
            ?.includes('GET') ||
            !response.headers
              .get('Access-Control-Allow-Headers')
              ?.toLowerCase()
              .includes('apikey'))) ||
        (body && !body(await response.json()))
      ) {
        throw new Error('Unexpected hosted response')
      }
    } catch {
      throw new Error(`Hosted smoke failed: ${label}`)
    }
    passed.push(label)
  }

  await check('Hello greeting', '/hello', {
    body: (data) => data.ok === true && data.message === 'Hello from Supabase!',
  })
  await check('Hello preflight', '/hello', { method: 'OPTIONS', status: 204 })
  const checkReader = (label, path, options) =>
    check(label, `/quran-reader${path}`, options)

  await checkReader('Quran preflight', '/v2/chapters', {
    method: 'OPTIONS',
    status: 204,
  })
  const hasOpeningChapter = (data) =>
    data.chapters?.some((chapter) => chapter.id === 1 && chapter.verses === 7)
  await checkReader('Quran v2 chapters', '/v2/chapters', {
    body: hasOpeningChapter,
  })
  await checkReader('Quran v2 chapters from server', '/v2/chapters', {
    requestOrigin: null,
    body: hasOpeningChapter,
  })
  await checkReader('Quran v2 verses and morphology', '/v2/verses?chapter=1', {
    body: (data) =>
      Boolean(data.translationName) &&
      data.nextPage === null &&
      data.verses?.length === 7 &&
      data.verses.every(
        (verse, index) =>
          verse.number === index + 1 && verse.arabic && verse.translationHtml,
      ) &&
      data.verses[0].words?.some(
        (word, index) =>
          word.position === index + 1 &&
          word.grammar?.status === 'available' &&
          word.grammar.segments?.length > 0,
      ),
  })
  await checkReader(
    'Lane dictionary entries',
    '/v2/dictionary/entries?root=كتب',
    {
      body: (data) =>
        data.entries?.some(({ entry }) => entry?.blocks?.length > 0),
    },
  )
  await checkReader(
    'Mufradat dictionary entries',
    '/v2/mufradat/entries?root=رحم',
    {
      body: (data) =>
        (data.status === 'matched' && Boolean(data.entry?.raw)) ||
        (data.status === 'multiple' &&
          data.entries?.some((entry) => Boolean(entry.raw))),
    },
  )
  await checkReader(
    'Quran coverage index',
    '/v2/coverage/lookup?mode=root&query=كتب',
    {
      body: (data) =>
        data.mode === 'root' && data.root === 'كتب' && data.total > 0,
    },
  )
  await checkReader('Legacy Quran chapters', '/chapters', {
    body: (data) =>
      data.chapters?.some((chapter) => chapter.id === 1 && chapter.name_simple),
  })
  await checkReader('Legacy Quran verses', '/verses?chapter=1', {
    body: (data) =>
      Boolean(data.pagination) &&
      data.verses?.some(
        (verse) => verse.verse_number === 1 && verse.text_uthmani,
      ),
  })
  await checkReader('Quran invalid chapter', '/v2/verses?chapter=115', {
    status: 400,
    body: (data) => typeof data.error === 'string',
  })
  await checkReader('Quran disallowed origin', '/v2/chapters', {
    status: 403,
    requestOrigin: 'https://invalid.example',
  })
  return passed
}
