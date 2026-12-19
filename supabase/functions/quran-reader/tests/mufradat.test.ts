import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { createQuranHandler } from '../handler.ts'
import {
  createBundledMufradatReader,
  InvalidMufradatCursor,
} from '../bundled-mufradat.ts'
import {
  MufradatEntrySchema,
  MufradatResponseSchema,
} from '../../../../packages/api-contracts/src/quran.ts'

const origin = 'https://usmaanalii.github.io'
function buildMufradatRequest(query = 'root=رحم') {
  return new Request(
    `https://example.com/functions/v1/quran-reader/v2/mufradat?${query}`,
    { headers: { Origin: origin } },
  )
}
async function withMufradatData(
  run: (directory: string) => Promise<void>,
  { expanded = false }: { expanded?: boolean } = {},
) {
  const directory = await mkdtemp(join(tmpdir(), 'mufradat-backend-'))
  try {
    execFileSync('python3', [
      new URL(
        '../../../../apps/prototype/scripts/mufradat-data/import.py',
        import.meta.url,
      ).pathname,
      ...(expanded ? ['--expanded'] : []),
      '--output',
      directory,
    ])
    await run(directory)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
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

it('returns both Mufradat entries in v2 and their IDs as ambiguous in the legacy response', async () => {
  await withMufradatData(
    async (directory) => {
      const read = buildMufradatHandler(directory)
      const response = await read(
        new Request(
          'https://example.com/functions/v1/quran-reader/v2/mufradat/entries?root=بعد',
          { headers: { Origin: origin } },
        ),
      )
      expect(response.status).toBe(200)
      expect(await response.json()).toMatchObject({
        status: 'multiple',
        entries: [
          { id: 'jk-l1592', headword: 'بعد' },
          { id: 'jk-l1605', headword: 'بعد' },
        ],
      })
      expect(
        await (await read(buildMufradatRequest('root=بعد'))).json(),
      ).toEqual({
        status: 'ambiguous',
        ids: ['jk-l1592', 'jk-l1605'],
      })
    },
    { expanded: true },
  )
})

it('returns both reviewed Mufradat matches for بعد through the registered function', async () => {
  await withMufradatData(
    async (directory) => {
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
              pathToFileURL(`${directory}/`),
            ),
          )
        },
      })
      try {
        vi.resetModules()
        await import('../index.ts')
        const response = await (await registered.promise)(
          new Request(
            'https://example.com/functions/v1/quran-reader/v2/mufradat/entries?root=بعد',
            { headers: { Origin: origin } },
          ),
        )
        expect(response.status).toBe(200)
        expect(await response.json()).toMatchObject({
          status: 'multiple',
          entries: [{ id: 'jk-l1592' }, { id: 'jk-l1605' }],
        })
      } finally {
        vi.unstubAllGlobals()
      }
    },
    { expanded: true },
  )
})

it('returns four reviewed Al-Baqarah matches from release data', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mufradat-release-'))
  try {
    execFileSync(
      'pnpm',
      ['--filter', 'prototype', 'mufradat:data', '--output', directory],
      { stdio: 'pipe' },
    )
    const read = buildMufradatHandler(directory)
    const results = await Promise.all(
      ['كتب', 'رزق', 'نفق', 'علم'].map(async (root) => {
        const response = await read(
          buildMufradatRequest(new URLSearchParams({ root }).toString()),
        )
        expect(response.status).toBe(200)
        return MufradatResponseSchema.parse(await response.json())
      }),
    )
    expect(results).toMatchObject([
      { status: 'matched', entry: { id: 'jk-l13005', headword: 'كتب' } },
      { status: 'matched', entry: { id: 'jk-l5926', headword: 'رزق' } },
      { status: 'matched', entry: { id: 'jk-l15505', headword: 'نفق' } },
      { status: 'matched', entry: { id: 'jk-l10519', headword: 'علم' } },
    ])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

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

it('returns the Arabic entry without Quran Foundation credentials', async () => {
  await withMufradatData(async (directory) => {
    const response = await buildMufradatHandler(directory)(
      buildMufradatRequest(),
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    const result = MufradatResponseSchema.parse(await response.json())
    expect(result).toMatchObject({
      status: 'matched',
      entry: {
        id: 'jk-l5840',
        headword: 'رحم',
        pages: ['PageV01P190', 'PageV01P191'],
      },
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
  expect(await response.json()).toEqual({
    error: 'Mufradat temporarily unavailable.',
  })
})

it('returns 503 when a Mufradat request is cancelled during a stalled article read', async () => {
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

    expect(result?.status).toBe(503)
    expect(await result?.json()).toEqual({
      error: 'Mufradat temporarily unavailable.',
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
    expect(MufradatResponseSchema.parse(await response.json())).toMatchObject({
      status: 'matched',
      entry: { id: 'jk-l575', headword: 'اله' },
    })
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
    expect(await response.json()).toEqual({ status: 'missing' })
  })
})

it('returns 503 for altered entry text and returns the match after the file is restored', async () => {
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
    expect(failed.status).toBe(503)
    expect(await failed.json()).toEqual({
      error: 'Mufradat temporarily unavailable.',
    })
    await writeFile(path, original)
    expect(
      MufradatResponseSchema.parse(
        await (await read(buildMufradatRequest())).json(),
      ),
    ).toMatchObject({ status: 'matched', entry: { id: 'jk-l5840' } })
  })
})

it('returns 503 when an entry ID differs from the reviewed mapping', async () => {
  await withMufradatData(async (directory) => {
    const path = 'entries/jk-l5840.json'
    const original = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(directory, path), 'utf8')),
    )
    await replaceAsset(directory, path, { ...original, id: 'jk-l3990' })
    const response = await buildMufradatHandler(directory)(
      buildMufradatRequest(),
    )
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      error: 'Mufradat temporarily unavailable.',
    })
  })
})

it('returns the same match on a repeat lookup after the bundled files change', async () => {
  await withMufradatData(async (directory) => {
    const { legacy: read } = createBundledMufradatReader(
      readFile,
      pathToFileURL(`${directory}/`),
    )
    const result = await read({ root: 'رحم' }, new AbortController().signal)
    await writeFile(join(directory, 'entries/jk-l5840.json'), 'changed')
    await writeFile(join(directory, 'index.json'), 'changed')
    await writeFile(join(directory, 'manifest.json'), 'changed')
    expect(await read({ root: 'رحم' }, new AbortController().signal)).toEqual(
      result,
    )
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
  const { legacy } = createBundledMufradatReader(readFile, directory)
  const signal = new AbortController().signal
  const first = await legacy({ root: 'root-1' }, signal)
  expect(first.status).toBe('matched')

  for (let line = 2; line <= lineCount; line += 1) {
    await legacy({ root: `root-${line}` }, signal)
  }

  expect(await legacy({ root: 'root-1' }, signal)).toEqual(first)
  const oldestArticle = new URL('entries/jk-l1.json', directory)
  expect(
    readFile.mock.calls.filter(([path]) => path.href === oldestArticle.href),
  ).toHaveLength(2)
})

it('returns ambiguous candidates when a key maps to several entries', async () => {
  await withMufradatData(async (directory) => {
    await replaceAsset(directory, 'index.json', {
      roots: { رحم: ['jk-l5840', 'jk-l3990'] },
      lemmas: {},
    })
    const response = await buildMufradatHandler(directory)(
      buildMufradatRequest(),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: 'ambiguous',
      ids: ['jk-l5840', 'jk-l3990'],
    })
  })
})

it('returns no match for an unreviewed root', async () => {
  await withMufradatData(async (directory) => {
    const response = await buildMufradatHandler(directory)(
      buildMufradatRequest('root=بسم'),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'missing' })
  })
})

function setupMufradatPaging() {
  const ids = Array.from({ length: 9 }, (_, index) => `jk-l${index + 1}`)
  const root = 'رحم'
  const files = new Map<string, Uint8Array>()
  const addJsonFile = (name: string, value: unknown) => {
    files.set(name, Buffer.from(JSON.stringify(value)))
  }
  addJsonFile('index.json', { roots: { [root]: ids, بعد: ids }, lemmas: {} })
  for (const [index, id] of ids.entries()) {
    addJsonFile(`entries/${id}.json`, {
      id,
      headword: root,
      startLine: index + 1,
      endLine: index + 1,
      sourceUrl: `https://github.com/OpenITI/0525AH/blob/${'a'.repeat(40)}/data/0502RaghibIsbahani/0502RaghibIsbahani.Mufradat/0502RaghibIsbahani.Mufradat.JK001150-ara1#L1-L1`,
      raw: root,
      pages: [],
      paragraphs: [root],
    })
  }
  addJsonFile('manifest.json', {
    files: Object.fromEntries(
      Array.from(files, ([name, bytes]) => [
        name,
        createHash('sha256').update(bytes).digest('hex'),
      ]),
    ),
  })
  const readFile = vi.fn(async (url: URL) => {
    const bytes = files.get(url.pathname.slice(1))
    if (!bytes) throw new Error('Unexpected test asset')
    return bytes
  })
  const reader = createBundledMufradatReader(readFile, new URL('file:///'))
  const signal = new AbortController().signal
  return { ids, root, readFile, reader, signal }
}

it('returns successive Mufradat entries for a root', async () => {
  const { ids, root, readFile, reader, signal } = setupMufradatPaging()

  const firstPage = await reader.page({ root }, undefined, signal)

  expect(firstPage.total).toBe(9)
  expect(firstPage.entries.map((entry) => entry.id)).toEqual(ids.slice(0, 4))
  expect(firstPage.nextCursor).not.toBeNull()
  expect(readFile).toHaveBeenCalledTimes(6)

  const secondPage = await reader.page(
    { root },
    firstPage.nextCursor ?? undefined,
    signal,
  )

  expect(secondPage.entries.map((entry) => entry.id)).toEqual(ids.slice(4, 8))

  const finalPage = await reader.page(
    { root },
    secondPage.nextCursor ?? undefined,
    signal,
  )

  expect(finalPage.entries.map((entry) => entry.id)).toEqual(ids.slice(8))
  expect(finalPage.nextCursor).toBeNull()
})

it('rejects a Mufradat cursor for a different root', async () => {
  const { root, reader, signal } = setupMufradatPaging()

  const firstPage = await reader.page({ root }, undefined, signal)

  await expect(
    reader.page({ root: 'بعد' }, firstPage.nextCursor ?? undefined, signal),
  ).rejects.toThrow(InvalidMufradatCursor)
})

it('rejects a Mufradat cursor with an invalid offset', async () => {
  const { root, reader, signal } = setupMufradatPaging()

  const firstPage = await reader.page({ root }, undefined, signal)

  await expect(
    reader.page(
      { root },
      firstPage.nextCursor?.replace(/\.4\./, '.5.'),
      signal,
    ),
  ).rejects.toThrow(InvalidMufradatCursor)
})

it('rejects a Mufradat cursor from another revision', async () => {
  const { root, reader, signal } = setupMufradatPaging()

  const firstPage = await reader.page({ root }, undefined, signal)

  const staleCursor = `${'b'.repeat(64)}${firstPage.nextCursor?.slice(64)}`

  await expect(reader.page({ root }, staleCursor, signal)).rejects.toThrow(
    InvalidMufradatCursor,
  )
})
