import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { globSync, readFileSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { load } from 'js-yaml'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readFunctionInventory } from '../pages-release/functions.mjs'
import { assertOperationCoverage } from './operation-coverage.mts'
import { assertOpenApiStructure } from './validate.mts'

const generator = fileURLToPath(new URL('./generate.mts', import.meta.url))
const root = new URL('../../', import.meta.url)

function generate(scope, ...options) {
  return execFileSync(
    process.execPath,
    ['--disable-warning=ExperimentalWarning', generator, scope, ...options],
    {
      encoding: 'utf8',
    },
  )
}

test('publishes the twelve Reader v3 reads and numbered Mushaf as the public API', () => {
  const { paths } = JSON.parse(generate('public-candidate'))
  const reader = '/functions/v1/quran-reader/v3'

  assert.deepEqual(Object.keys(paths).sort(), [
    '/functions/v1/mushaf-reader/pages/{page}',
    `${reader}/chapters`,
    `${reader}/chapters/{chapter}/verses`,
    `${reader}/chapters/{chapter}/verses/{verse}/words/{position}`,
    `${reader}/dictionaries/lane/entries`,
    `${reader}/dictionaries/mufradat/entries`,
    `${reader}/quran-com-content-explorer/audio`,
    `${reader}/quran-com-content-explorer/details`,
    `${reader}/quran-com-content-explorer/sources`,
    `${reader}/quran-com-content-explorer/study`,
    `${reader}/quran-com-content-explorer/translation`,
    `${reader}/search`,
    `${reader}/word-root-coverage`,
  ])
})

test('generates a repeatable, structurally valid OpenAPI 3.1 catalogue with additive chapter fields', async () => {
  const path = '/functions/v1/quran-reader/v3/chapters'

  const output = generate('full')

  const document = JSON.parse(output)
  const operation = document.paths[path].get
  const response = operation.responses[200].content['application/json'].schema
  assert.equal(document.openapi, '3.1.0')
  assert.equal(operation.operationId, 'listQuranChapterCatalogue')
  assert.deepEqual(operation.security, [])
  assert.deepEqual(response.required, ['items'])
  assert.ok(response.properties.items.items.required.includes('id'))
  assert.notEqual(response.additionalProperties, false)
  await assertOpenApiStructure(output)
  assert.equal(generate('full'), output)
})

for (const scope of ['full', 'public-candidate', 'pages']) {
  test(`documents a chapter request ID for accepted reads in the ${scope} reference`, () => {
    const revision = scope === 'pages' ? ['a'.repeat(40)] : []
    const { paths } = JSON.parse(generate(scope, ...revision))
    const { responses } = paths['/functions/v1/quran-reader/v3/chapters'].get

    for (const status of [200, 400, 405, 429, 502, 503]) {
      const header = responses[status].headers?.['X-Request-Id']

      assert.equal(header?.required, true)
      assert.equal(header.schema.format, 'uuid')
      assert.match(header.description, /Access-Control-Expose-Headers/)
    }

    assert.equal(responses[403].headers?.['X-Request-Id'], undefined)
  })
}

test('documents the verse page path coordinate and optional query parameters', () => {
  const { paths } = JSON.parse(generate('full'))
  const operation =
    paths['/functions/v1/quran-reader/v3/chapters/{chapter}/verses'].get

  assert.deepEqual(
    operation.parameters.map(({ name, in: location, required }) => [
      name,
      location,
      Boolean(required),
    ]),
    [
      ['chapter', 'path', true],
      ['page', 'query', false],
      ['include', 'query', false],
    ],
  )
})

test('documents only numbered Mushaf pages with page identity and font digest', () => {
  const prefix = '/functions/v1/mushaf-reader'

  const { paths } = JSON.parse(generate('full'))
  const current = paths[`${prefix}/pages/{page}`]?.get
  assert.deepEqual(
    Object.keys(paths).filter((path) => path.startsWith(prefix)),
    [`${prefix}/pages/{page}`],
  )

  assert.deepEqual(
    current?.parameters.map(({ name, in: location, required }) => [
      name,
      location,
      required,
    ]),
    [['page', 'path', true]],
  )
  assert.equal(current.parameters[0].schema.maximum, 604)
  assert.ok(
    current.responses[200].content['application/json'].schema.required.includes(
      'number',
    ),
  )
  assert.deepEqual(Object.keys(current.responses), [
    '200',
    '403',
    '404',
    '405',
    '503',
  ])
  assert.equal(current.responses[405].headers.Allow.schema.const, 'GET')
  assert.equal(current.responses[405].headers.Allow.required, true)
  assert.deepEqual(
    current.responses[405].content['application/json'].schema.required,
    ['error'],
  )
  assert.ok(
    current.responses[200].content['application/json'].schema.required.includes(
      'fontSha256',
    ),
  )
})

test('includes only versioned signed-in operations in the full catalogue', () => {
  const accountPath = '/functions/v1/account-deletion'
  const vocabularyPath = '/functions/v1/prototype-quran-vocabulary-tracker'
  const full = JSON.parse(generate('full'))
  const candidate = JSON.parse(generate('public-candidate'))
  const privatePaths = Object.keys(full.paths).filter(
    (path) => path.startsWith(accountPath) || path.startsWith(vocabularyPath),
  )

  assert.equal(privatePaths.length, 9)
  assert.ok(
    privatePaths.every(
      (path) =>
        path.startsWith(`${accountPath}/v1/`) ||
        path.startsWith(`${vocabularyPath}/v1/`),
    ),
  )
  assert.equal(full.paths[accountPath], undefined)
  assert.equal(full.paths[vocabularyPath], undefined)
  assert.equal(full.components.securitySchemes.userBearer.scheme, 'bearer')
  assert.ok(privatePaths.every((path) => candidate.paths[path] === undefined))
  assert.equal(candidate.components?.securitySchemes?.userBearer, undefined)
})

test('exports the selected chapter read under Quran Translation & Grammar without authentication', async () => {
  const path = '/functions/v1/quran-reader/v3/chapters'
  const full = JSON.parse(generate('full'))
  const chapter = full.paths[path].get

  const source = generate('full', '--only', chapter.operationId)
  const document = JSON.parse(source)

  assert.deepEqual(document.paths, { [path]: { get: chapter } })
  assert.deepEqual(chapter.tags, ['Quran Translation & Grammar'])
  assert.deepEqual(
    document.tags.map(({ name }) => name),
    chapter.tags,
  )
  assert.equal(document.components?.securitySchemes, undefined)
  await assertOpenApiStructure(source)
})

test('combines the selected verse and learning status operations with their own security requirements', async () => {
  const verses = '/functions/v1/quran-reader/v3/chapters/{chapter}/verses'
  const status =
    '/functions/v1/prototype-quran-vocabulary-tracker/v1/me/learned-words/status'
  const full = JSON.parse(generate('full'))

  const source = generate(
    'full',
    '--only',
    'getQuranVersePage',
    'listVocabularyOccurrenceStatuses',
  )
  const document = JSON.parse(source)

  assert.deepEqual(document.paths, {
    [verses]: full.paths[verses],
    [status]: full.paths[status],
  })
  assert.deepEqual(
    document.components?.securitySchemes,
    full.components.securitySchemes,
  )
  await assertOpenApiStructure(source)
})

test('rejects a public selection containing a signed-in operation without writing a partial specification', () => {
  const privateId = 'listLearnedWords'

  assert.throws(
    () =>
      generate(
        'public-candidate',
        '--only',
        'listQuranChapterCatalogue',
        privateId,
      ),
    (error) =>
      error.status === 1 &&
      error.stdout === '' &&
      error.stderr.includes(
        `Unknown operation in public-candidate: ${privateId}`,
      ),
  )
})

test('requires an explicit catalogue scope before writing a specification', () => {
  assert.throws(
    () => generate('internal'),
    (error) =>
      error.status === 1 &&
      error.stdout === '' &&
      error.stderr.includes('full | public-candidate'),
  )
})

test('rejects a catalogue missing a routed operation', () => {
  const path = '/functions/v1/quran-reader/v3/chapters'
  const document = JSON.parse(generate('full'))
  delete document.paths[path]

  assert.throws(() => assertOperationCoverage(document.paths, 'full'), {
    message: `Missing OpenAPI operation: GET ${path}`,
  })
})

test('rejects a catalogue that still documents a retired route', () => {
  const path = '/functions/v1/quran-reader/v2/retired-chapters'
  const document = JSON.parse(generate('full'))
  document.paths[path] =
    document.paths['/functions/v1/quran-reader/v3/chapters']

  assert.throws(() => assertOperationCoverage(document.paths, 'full'), {
    message: `Unrouted OpenAPI operation: GET ${path}`,
  })
})

test('rejects an OpenAPI response reference to a separate file', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openapi-reference-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const responseFile = join(directory, 'response.json')
  const document = JSON.parse(generate('full'))
  const responses =
    document.paths['/functions/v1/quran-reader/v3/chapters'].get.responses
  await writeFile(responseFile, JSON.stringify(responses[200]))

  responses[200] = { $ref: pathToFileURL(responseFile).href }

  await assert.rejects(
    () => assertOpenApiStructure(JSON.stringify(document)),
    /references must be local to the document/,
  )
})

test('keeps the manual research worker private and requires its separate bearer', () => {
  const path = '/functions/v1/prototype-hifz-research/v1/mcp'
  const operation = JSON.parse(generate('full')).paths[path]?.post

  assert.deepEqual(operation?.security, [{ researchBearer: [] }])
  assert.ok(operation.responses[200].content['text/event-stream'])
  assert.equal(JSON.parse(generate('public-candidate')).paths[path], undefined)
})

test('documents the active configured and manually released Edge Functions', async () => {
  const { owners } = load(
    readFileSync(new URL('supabase/ownership.yaml', root), 'utf8'),
  )
  const manual = Object.values(owners)
    .filter((owner) => owner.release === 'manual')
    .map((owner) => owner.edge)
  const { paths } = JSON.parse(generate('full'))
  const { targets } = await readFunctionInventory('working tree', {
    readAt: (_revision, path) => readFileSync(new URL(path, root), 'utf8'),
    filesAt: () => globSync('supabase/functions/**/*.ts', { cwd: root }),
  })

  assert.deepEqual(
    new Set(Object.keys(paths).map((path) => path.split('/')[3])),
    new Set([...targets.map(({ slug }) => slug), ...manual]),
  )
})

test('documents each learned-word operation with private access and operation-specific wire shapes', () => {
  const path =
    '/functions/v1/prototype-quran-vocabulary-tracker/v1/me/learned-words'
  const full = JSON.parse(generate('full'))
  const publicCandidate = JSON.parse(generate('public-candidate'))
  const operations = [
    ['', 'get', ['items', 'totalLearned', 'nextCursor']],
    ['/status', 'post', ['items']],
    ['/{occurrence}', 'put', ['occurrence', 'learnedAt']],
    ['/{occurrence}/removals', 'post', ['removalId']],
    [
      '/{occurrence}/removals/{removalId}/undo',
      'post',
      ['occurrence', 'learnedAt'],
    ],
  ]

  for (const [suffix, method, fields] of operations) {
    const operation = full.paths[path + suffix]?.[method]

    assert.deepEqual(operation?.security, [{ userBearer: [] }])
    assert.deepEqual(
      operation.responses[200].content['application/json'].schema.required,
      fields,
    )
    assert.ok(operation.responses[401].content['application/problem+json'])
    assert.equal(publicCandidate.paths[path + suffix], undefined)
  }

  assert.ok(full.paths[path + operations.at(-1)[0]].post.responses[409])
})

test('documents private account deletion operations with narrow request and response shapes', () => {
  const prefix = '/functions/v1/account-deletion/v1/intents'
  const full = JSON.parse(generate('full'))
  const publicCandidate = JSON.parse(generate('public-candidate'))
  const operations = [
    {
      suffix: '',
      requestFields: ['app'],
      status: 201,
      responseFields: ['status', 'intent'],
    },
    {
      suffix: '/{id}/verify',
      requestFields: ['code'],
      status: 200,
      responseFields: ['status'],
    },
    { suffix: '/{id}/cancel', status: 200, responseFields: ['status'] },
    { suffix: '/{id}/confirm', status: 204 },
  ]

  for (const { suffix, requestFields, status, responseFields } of operations) {
    const operation = full.paths[prefix + suffix]?.post

    assert.deepEqual(operation?.security, [{ userBearer: [] }])
    assert.deepEqual(
      operation.requestBody?.content['application/json'].schema.required,
      requestFields,
    )
    assert.deepEqual(
      operation.responses[status].content?.['application/json'].schema.required,
      responseFields,
    )
    assert.ok(operation.responses[401].content['application/problem+json'])
    assert.equal(publicCandidate.paths[prefix + suffix], undefined)

    if (suffix) {
      assert.ok(
        operation.parameters.some(
          ({ name, in: location, schema }) =>
            name === 'id' && location === 'path' && schema.format === 'uuid',
        ),
      )
    }
  }

  assert.ok(full.paths[`${prefix}/{id}/cancel`].post.responses[202])
  assert.ok(full.paths[`${prefix}/{id}/confirm`].post.responses[202])
})

test('rejects a search example missing the required ready-page fields', async () => {
  const document = JSON.parse(generate('public-candidate'))
  const path = '/functions/v1/quran-reader/v3/search'
  const response = document.paths[path].get.responses[200]
  response.content['application/json'].example = { status: 'ready' }

  await assert.rejects(
    () => assertOpenApiStructure(JSON.stringify(document)),
    /\/example/,
  )
})

test('includes validated response examples in the public Search and Coverage reference', async () => {
  const source = generate('public-candidate')
  const { paths } = JSON.parse(source)

  for (const route of ['search', 'word-root-coverage']) {
    assert.ok(
      paths[`/functions/v1/quran-reader/v3/${route}`].get.responses[200]
        .content['application/json'].example,
    )
  }
  await assertOpenApiStructure(source)
})
