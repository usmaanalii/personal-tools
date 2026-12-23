import { execFileSync } from 'node:child_process'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { createQuranHandler } from '../handler.ts'
import { createBundledMufradatReader } from '../bundled-mufradat.ts'
import {
  MufradatEntrySchema,
  MufradatCollectionSchema,
} from '../../../../packages/api-contracts/src/quran-mufradat.ts'

const origin = 'https://usmaanalii.github.io'

function buildMufradatRequest(query = 'root=رحم') {
  return new Request(
    `https://example.com/functions/v1/quran-reader/v3/dictionaries/mufradat/entries?${query}`,
    { headers: { Origin: origin } },
  )
}

async function withMufradatData(run: (directory: string) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), 'mufradat-backend-'))
  try {
    execFileSync('python3', [
      fileURLToPath(
        new URL(
          '../../../../apps/prototype/scripts/mufradat-data/import.py',
          import.meta.url,
        ),
      ),
      '--output',
      directory,
    ])
    await run(directory)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

const itWithReleaseMufradat = it.extend(
  'releaseDirectory',
  { scope: 'file' },
  // biome-ignore lint/correctness/noEmptyPattern: Vitest requires fixture dependencies to be destructured.
  async ({}, { onCleanup }) => {
    const directory = await mkdtemp(join(tmpdir(), 'mufradat-release-'))
    onCleanup(() => rm(directory, { recursive: true, force: true }))
    execFileSync(
      'pnpm',
      ['--filter', 'prototype', 'mufradat:data', '--output', directory],
      { stdio: 'pipe' },
    )

    return directory
  },
)

function buildMufradatHandler(directory: string) {
  const mufradat = createBundledMufradatReader(
    readFile,
    pathToFileURL(`${directory}/`),
  )
  return createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: 'prelive',
    origins: [origin],
    mufradat,
  })
}

async function replaceAsset(directory: string, path: string, value: unknown) {
  const bytes = JSON.stringify(value)
  await writeFile(join(directory, path), bytes)
  const manifest = JSON.parse(
    await readFile(join(directory, 'manifest.json'), 'utf8'),
  )
  await writeFile(
    join(directory, 'manifest.json'),
    JSON.stringify({
      ...manifest,
      files: {
        ...manifest.files,
        [path]: createHash('sha256').update(bytes).digest('hex'),
      },
    }),
  )
}

describe('Mufradat release bundle', () => {
  // The package build has its own deadline, separate from the handler checks.
  itWithReleaseMufradat.beforeAll(({ releaseDirectory }) =>
    access(join(releaseDirectory, 'manifest.json')),
  )

  itWithReleaseMufradat(
    'returns both Mufradat entries for the reviewed root',
    async ({ releaseDirectory }) => {
      const read = buildMufradatHandler(releaseDirectory)
      const response = await read(
        new Request(
          'https://example.com/functions/v1/quran-reader/v3/dictionaries/mufradat/entries?root=بعد',
          { headers: { Origin: origin } },
        ),
      )
      expect(response.status).toBe(200)
      expect(await response.json()).toMatchObject({
        status: 'ambiguous',
        items: [
          { id: 'jk-l1592', headword: 'بعد' },
          { id: 'jk-l1605', headword: 'بعد' },
        ],
      })
    },
  )

  itWithReleaseMufradat(
    'returns both reviewed Mufradat matches for بعد through the registered function',
    async ({ releaseDirectory }) => {
      const registered =
        Promise.withResolvers<(request: Request) => Promise<Response>>()
      const packaged = new URL('../mufradat-data/', import.meta.url)
      vi.stubGlobal('Deno', {
        env: { get: () => undefined },
        serve: (read: (request: Request) => Promise<Response>) =>
          registered.resolve(read),
        readFile: (path: URL) => {
          if (!path.href.startsWith(packaged.href))
            throw new Error('Unexpected asset path')
          return readFile(
            new URL(
              path.href.slice(packaged.href.length),
              pathToFileURL(`${releaseDirectory}/`),
            ),
          )
        },
      })
      try {
        vi.resetModules()
        await import('../index.ts')
        const response = await (await registered.promise)(
          new Request(
            'https://example.com/functions/v1/quran-reader/v3/dictionaries/mufradat/entries?root=بعد',
            { headers: { Origin: origin } },
          ),
        )
        expect(response.status).toBe(200)
        expect(await response.json()).toMatchObject({
          status: 'ambiguous',
          items: [{ id: 'jk-l1592' }, { id: 'jk-l1605' }],
        })
      } finally {
        vi.unstubAllGlobals()
      }
    },
  )

  itWithReleaseMufradat(
    'returns four reviewed Al-Baqarah matches from release data',
    async ({ releaseDirectory }) => {
      const read = buildMufradatHandler(releaseDirectory)

      const results = await Promise.all(
        ['كتب', 'رزق', 'نفق', 'علم'].map(async (root) => {
          const response = await read(
            buildMufradatRequest(new URLSearchParams({ root }).toString()),
          )
          expect(response.status).toBe(200)
          return MufradatCollectionSchema.parse(await response.json())
        }),
      )

      expect(results).toMatchObject([
        { status: 'available', items: [{ id: 'jk-l13005', headword: 'كتب' }] },
        { status: 'available', items: [{ id: 'jk-l5926', headword: 'رزق' }] },
        { status: 'available', items: [{ id: 'jk-l15505', headword: 'نفق' }] },
        { status: 'available', items: [{ id: 'jk-l10519', headword: 'علم' }] },
      ])
    },
  )
})

it('returns the Arabic entry without Quran Foundation credentials', async () => {
  await withMufradatData(async (directory) => {
    const response = await buildMufradatHandler(directory)(
      buildMufradatRequest(),
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    const result = MufradatCollectionSchema.parse(await response.json())
    expect(result).toMatchObject({
      status: 'available',
      items: [
        {
          id: 'jk-l5840',
          headword: 'رحم',
          pages: ['PageV01P190', 'PageV01P191'],
        },
      ],
    })
  })
})

it('returns 503 when the source reader is not configured', async () => {
  const read = createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: 'prelive',
    origins: [origin],
  })
  const response = await read(buildMufradatRequest())
  expect(response.status).toBe(503)
  expect(await response.json()).toMatchObject({
    code: 'CONTENT_UNAVAILABLE',
  })
})

it('returns a temporarily unavailable page when a Mufradat request is cancelled during a stalled article read', async () => {
  await withMufradatData(async (directory) => {
    const started = Promise.withResolvers<void>()
    const stalledArticle = Promise.withResolvers<Uint8Array>()
    const mufradat = createBundledMufradatReader(
      async (url) => {
        if (url.pathname.includes('/entries/')) {
          started.resolve()
          return stalledArticle.promise
        }

        return readFile(url)
      },
      pathToFileURL(`${directory}/`),
    )
    const read = createQuranHandler({
      clientId: '',
      clientSecret: '',
      environment: 'prelive',
      origins: [origin],
      mufradat,
    })
    const controller = new AbortController()

    const response = read(
      new Request(buildMufradatRequest(), { signal: controller.signal }),
    )
    const first = await Promise.race([
      started.promise.then(() => 'started'),
      response,
    ])
    expect(first).toBe('started')
    controller.abort()
    const result = await Promise.race([
      response,
      new Promise<undefined>((resolve) => setImmediate(resolve)),
    ])
    stalledArticle.reject(new Error('Article read failed'))
    await response

    expect(result?.status).toBe(200)
    expect(await result?.json()).toEqual({
      status: 'temporarily_unavailable',
      items: [],
      nextCursor: null,
    })
  })
})

it.each([
  {
    description: 'rejects a lookup without a root or lemma',
    query: '',
    status: 400,
  },
  { description: 'rejects an empty root', query: 'root=', status: 400 },
  {
    description: 'rejects a root longer than 16 characters',
    query: `root=${'ر'.repeat(17)}`,
    status: 400,
  },
  {
    description: 'rejects a lemma longer than 80 characters',
    query: `lemma=${'ر'.repeat(81)}`,
    status: 400,
  },
  {
    description: 'rejects repeated root parameters',
    query: 'root=رحم&root=حمد',
    status: 400,
  },
  {
    description: 'rejects surface-word matching parameters',
    query: 'root=رحم&surface=الرحيم',
    status: 400,
  },
  {
    description: 'accepts a root at the 16-character limit',
    query: `root=${'ر'.repeat(16)}`,
    status: 200,
  },
  {
    description: 'accepts a lemma at the 80-character limit',
    query: `lemma=${'ر'.repeat(80)}`,
    status: 200,
  },
])('$description', async ({ query, status }) => {
  await withMufradatData(async (directory) => {
    expect(
      (await buildMufradatHandler(directory)(buildMufradatRequest(query)))
        .status,
    ).toBe(status)
  })
})

it('returns the Allah entry when its lemma overrides the root', async () => {
  await withMufradatData(async (directory) => {
    const response = await buildMufradatHandler(directory)(
      buildMufradatRequest('root=رحم&lemma=ٱللَّه'),
    )
    expect(MufradatCollectionSchema.parse(await response.json())).toMatchObject(
      {
        status: 'available',
        items: [{ id: 'jk-l575', headword: 'اله' }],
      },
    )
  })
})

it('returns no match when the lemma mapping is explicitly empty', async () => {
  await withMufradatData(async (directory) => {
    await replaceAsset(directory, 'index.json', {
      roots: { رحم: ['jk-l5840'] },
      lemmas: { رَحِيم: [] },
    })
    const response = await buildMufradatHandler(directory)(
      buildMufradatRequest('root=رحم&lemma=رَحِيم'),
    )
    expect(await response.json()).toEqual({
      status: 'missing',
      items: [],
      nextCursor: null,
    })
  })
})

it('returns a temporarily unavailable page for altered entry text and returns the match after restoration', async () => {
  await withMufradatData(async (directory) => {
    const path = join(directory, 'entries/jk-l5840.json')
    const original = await readFile(path)
    const entry = MufradatEntrySchema.parse(
      JSON.parse(original.toString('utf8')),
    )
    await writeFile(
      path,
      JSON.stringify({ ...entry, paragraphs: ['Changed source wording'] }),
    )
    const read = buildMufradatHandler(directory)
    const failed = await read(buildMufradatRequest())
    expect(failed.status).toBe(200)
    expect(await failed.json()).toEqual({
      status: 'temporarily_unavailable',
      items: [],
      nextCursor: null,
    })
    await writeFile(path, original)
    expect(
      MufradatCollectionSchema.parse(
        await (await read(buildMufradatRequest())).json(),
      ),
    ).toMatchObject({ status: 'available', items: [{ id: 'jk-l5840' }] })
  })
})

it('returns a temporarily unavailable page when an entry ID differs from the reviewed mapping', async () => {
  await withMufradatData(async (directory) => {
    const path = 'entries/jk-l5840.json'
    const original = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(directory, path), 'utf8')),
    )
    await replaceAsset(directory, path, { ...original, id: 'jk-l3990' })
    const response = await buildMufradatHandler(directory)(
      buildMufradatRequest(),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: 'temporarily_unavailable',
      items: [],
      nextCursor: null,
    })
  })
})

it('returns the same match on a repeat lookup after the bundled files change', async () => {
  await withMufradatData(async (directory) => {
    const { page: read } = createBundledMufradatReader(
      readFile,
      pathToFileURL(`${directory}/`),
    )
    const result = await read(
      { root: 'رحم' },
      undefined,
      new AbortController().signal,
    )
    await writeFile(join(directory, 'entries/jk-l5840.json'), 'changed')
    await writeFile(join(directory, 'index.json'), 'changed')
    await writeFile(join(directory, 'manifest.json'), 'changed')
    expect(
      await read({ root: 'رحم' }, undefined, new AbortController().signal),
    ).toEqual(result)
  })
})

it('reloads the oldest Mufradat article after the cache reaches capacity', async () => {
  const directory = new URL('file:///mufradat-test/')
  const files = new Map<string, Buffer>()
  const roots: Record<string, string[]> = {}
  const lineCount = 257
  for (let line = 1; line <= lineCount; line += 1) {
    const id = `jk-l${line}`
    const root = `root-${line}`
    roots[root] = [id]
    files.set(
      `entries/${id}.json`,
      Buffer.from(
        JSON.stringify({
          id,
          headword: root,
          startLine: line,
          endLine: line,
          sourceUrl: `https://github.com/OpenITI/0525AH/blob/${'a'.repeat(40)}/data/0502RaghibIsbahani/0502RaghibIsbahani.Mufradat/0502RaghibIsbahani.Mufradat.JK001150-ara1#L${line}-L${line}`,
          raw: root,
          pages: [],
          paragraphs: [root],
        }),
      ),
    )
  }
  files.set('index.json', Buffer.from(JSON.stringify({ roots, lemmas: {} })))
  files.set(
    'manifest.json',
    Buffer.from(
      JSON.stringify({
        files: Object.fromEntries(
          Array.from(files, ([path, bytes]) => [
            path,
            createHash('sha256').update(bytes).digest('hex'),
          ]),
        ),
      }),
    ),
  )
  const readFile = vi.fn(async (path: URL) => {
    const bytes = files.get(path.href.slice(directory.href.length))
    if (!bytes) throw new Error(`Unexpected fixture path ${path.pathname}`)
    return bytes
  })
  const { page } = createBundledMufradatReader(readFile, directory)
  const signal = new AbortController().signal
  const first = await page({ root: 'root-1' }, undefined, signal)
  expect(first.total).toBe(1)

  for (let line = 2; line <= lineCount; line += 1) {
    await page({ root: `root-${line}` }, undefined, signal)
  }

  expect(await page({ root: 'root-1' }, undefined, signal)).toEqual(first)
  const oldestArticle = new URL('entries/jk-l1.json', directory)
  expect(
    readFile.mock.calls.filter(([path]) => path.href === oldestArticle.href),
  ).toHaveLength(2)
})

it('returns the verified entries in index order when a root maps to several entries', async () => {
  await withMufradatData(async (directory) => {
    await replaceAsset(directory, 'index.json', {
      roots: { رحم: ['jk-l5840', 'jk-l3990'] },
      lemmas: {},
    })
    const response = await buildMufradatHandler(directory)(
      buildMufradatRequest(),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      status: 'ambiguous',
      items: [{ id: 'jk-l5840' }, { id: 'jk-l3990' }],
    })
  })
})

it('returns no match for an unreviewed root', async () => {
  await withMufradatData(async (directory) => {
    const response = await buildMufradatHandler(directory)(
      buildMufradatRequest('root=بسم'),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: 'missing',
      items: [],
      nextCursor: null,
    })
  })
})
