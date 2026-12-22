import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { globSync, readFileSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readFunctionInventory } from '../pages-release/functions.mjs'
import { assertOperationCoverage } from './operation-coverage.mts'
import { assertOpenApiStructure } from './validate.mts'

const generator = fileURLToPath(new URL('./generate.mts', import.meta.url))
const root = new URL('../../', import.meta.url)

function generate(scope) {
  return execFileSync(
    process.execPath,
    ['--disable-warning=ExperimentalWarning', generator, scope],
    {
      encoding: 'utf8',
    },
  )
}

test('generates a repeatable, structurally valid OpenAPI 3.1 catalogue with additive chapter fields', async () => {
  const path = '/functions/v1/quran-reader/v2/chapters'

  const output = generate('full')

  const document = JSON.parse(output)
  const operation = document.paths[path].get
  const response = operation.responses[200].content['application/json'].schema
  assert.equal(document.openapi, '3.1.0')
  assert.equal(operation.operationId, 'getQuranChapters')
  assert.deepEqual(operation.security, [])
  assert.deepEqual(response.required, ['chapters'])
  assert.ok(response.properties.chapters.items.required.includes('id'))
  assert.notEqual(response.additionalProperties, false)
  await assertOpenApiStructure(output)
  assert.equal(generate('full'), output)
})

test('documents all Quran Reader routes, including provider-owned and compatibility responses', () => {
  const prefix = '/functions/v1/quran-reader/'

  const { paths } = JSON.parse(generate('full'))
  const reader = Object.fromEntries(
    Object.entries(paths)
      .filter(([path]) => path.startsWith(prefix))
      .map(([path, item]) => [path.slice(prefix.length), item.get]),
  )

  assert.deepEqual(Object.keys(reader).sort(), [
    'chapters',
    'v2/chapters',
    'v2/coverage/lookup',
    'v2/dictionary',
    'v2/dictionary/entries',
    'v2/mufradat',
    'v2/mufradat/entries',
    'v2/search',
    'v2/verses',
    'v2/word-details',
    'v3/chapters',
    'v3/chapters/{chapter}/verses',
    'v3/chapters/{chapter}/verses/{verse}/words/{position}',
    'v3/coverage',
    'v3/dictionaries/lane/entries',
    'v3/dictionaries/mufradat/entries',
    'v3/search',
    'verses',
  ])
  for (const path of ['chapters', 'verses']) {
    assert.equal(reader[path].deprecated, true)
    assert.equal(
      reader[path].responses[200].content['application/json'].schema,
      undefined,
    )
    assert.match(reader[path].description, /provider/)
  }
  assert.deepEqual(
    reader['v2/verses'].parameters.map(({ name, required }) => [
      name,
      Boolean(required),
    ]),
    [
      ['chapter', true],
      ['page', false],
      ['wordFields', false],
      ['include', false],
    ],
  )
  assert.equal(
    reader['v2/verses'].parameters.find(({ name }) => name === 'page').schema
      .default,
    1,
  )
  assert.deepEqual(Object.keys(reader['v2/coverage/lookup'].responses), [
    '200',
    '400',
    '403',
    '429',
    '503',
  ])
  assert.deepEqual(Object.keys(reader['v2/word-details'].responses), [
    '200',
    '400',
    '403',
    '404',
    '429',
    '502',
    '503',
  ])
  assert.equal(reader['v2/mufradat'].deprecated, true)
  assert.equal(reader['v2/dictionary'].deprecated, true)
})

test('describes numbered Mushaf pages and the retained first-page response separately', () => {
  const prefix = '/functions/v1/quran-com-mushaf'

  const { paths } = JSON.parse(generate('full'))
  const current = paths[`${prefix}/pages/{page}`]?.get
  const legacy = paths[`${prefix}/page-1`]?.get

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
  assert.deepEqual(Object.keys(current.responses), ['200', '403', '404', '503'])
  assert.equal(legacy?.deprecated, true)
  assert.ok(
    !legacy.responses[200].content['application/json'].schema.required.includes(
      'number',
    ),
  )
})

test('includes signed-in actions and the v3 reader routes only in the full catalogue', () => {
  const accountPath = '/functions/v1/account-deletion'
  const vocabularyPath = '/functions/v1/prototype-quran-vocabulary-learning'
  const referencePath = '/functions/v1/quran-reader/v3/chapters'

  const versePagePath =
    '/functions/v1/quran-reader/v3/chapters/{chapter}/verses'

  const full = JSON.parse(generate('full'))
  const candidate = JSON.parse(generate('public-candidate'))

  const account = full.paths[accountPath]?.post
  const vocabulary = full.paths[vocabularyPath]?.post
  assert.deepEqual(account?.security, [{ userBearer: [] }])
  assert.deepEqual(vocabulary?.security, [{ userBearer: [] }])
  assert.equal(full.components.securitySchemes.userBearer.scheme, 'bearer')
  assert.deepEqual(
    account.requestBody.content['application/json'].schema.oneOf.map(
      ({ properties }) => properties.action.const,
    ),
    ['confirm', 'begin', 'verify', 'cancel'],
  )
  assert.deepEqual(
    vocabulary.requestBody.content['application/json'].schema.oneOf.map(
      ({ properties }) => properties.action.const,
    ),
    ['library', 'page', 'learn', 'remove', 'undo'],
  )
  assert.deepEqual(Object.keys(account.responses), [
    '200',
    '201',
    '202',
    '204',
    '400',
    '401',
    '403',
    '409',
    '429',
    '503',
  ])
  assert.equal(account.responses[204].content, undefined)
  assert.deepEqual(Object.keys(vocabulary.responses), [
    '200',
    '400',
    '401',
    '403',
    '409',
    '422',
    '503',
  ])
  assert.ok(full.paths[referencePath]?.get)
  assert.ok(full.paths[versePagePath]?.get)
  assert.deepEqual(
    Object.keys(candidate.paths),
    Object.keys(full.paths).filter(
      (path) =>
        ![accountPath, vocabularyPath].includes(path) &&
        !path.startsWith(`${vocabularyPath}/`) &&
        !path.startsWith(`${accountPath}/`) &&
        !path.startsWith('/functions/v1/quran-reader/v3/'),
    ),
  )
  assert.equal(candidate.components?.securitySchemes?.userBearer, undefined)
  assert.ok(
    candidate.tags.every(
      ({ name }) =>
        !account.tags.includes(name) && !vocabulary.tags.includes(name),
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
  const path = '/functions/v1/quran-reader/v2/chapters'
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
    document.paths['/functions/v1/quran-reader/v2/chapters']

  assert.throws(() => assertOperationCoverage(document.paths, 'full'), {
    message: `Unrouted OpenAPI operation: GET ${path}`,
  })
})

test('rejects an OpenAPI response missing its required description', async () => {
  const path = '/functions/v1/quran-reader/v2/chapters'
  const document = JSON.parse(generate('full'))
  delete document.paths[path].get.responses[200].description

  await assert.rejects(
    () => assertOpenApiStructure(JSON.stringify(document)),
    /responses\/200: .*description.*must be present/,
  )
})

test('rejects an OpenAPI response reference to a separate file', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openapi-reference-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const responseFile = join(directory, 'response.json')
  const document = JSON.parse(generate('full'))
  const responses =
    document.paths['/functions/v1/quran-reader/v2/chapters'].get.responses
  await writeFile(responseFile, JSON.stringify(responses[200]))

  responses[200] = { $ref: pathToFileURL(responseFile).href }

  await assert.rejects(
    () => assertOpenApiStructure(JSON.stringify(document)),
    /references must be local to the document/,
  )
})

test('documents the active configured Edge Functions', async () => {
  const { paths } = JSON.parse(generate('full'))
  const { targets } = await readFunctionInventory('working tree', {
    readAt: (_revision, path) => readFileSync(new URL(path, root), 'utf8'),
    filesAt: () => globSync('supabase/functions/**/*.ts', { cwd: root }),
  })

  assert.deepEqual(
    new Set(Object.keys(paths).map((path) => path.split('/')[3])),
    new Set(targets.map(({ slug }) => slug)),
  )
})

test('documents each learned-word operation with private access and operation-specific wire shapes', () => {
  const path =
    '/functions/v1/prototype-quran-vocabulary-learning/v1/me/learned-words'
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
