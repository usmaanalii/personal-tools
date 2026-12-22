import { expect, it, vi } from 'vitest'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { createBundledMorphologyReader } from '../bundled-morphology.ts'
import {
  buildBismiChapter,
  withChapterAssets,
} from './test-utils/morphology-fixtures'
import {
  buildProviderVerseResponse,
  mockProviderAndRequestVerses,
  mockProviderRequests,
  origin,
} from './test-utils/verse-word-requests'

it('returns available grammar from the compressed chapter asset', async () => {
  await withChapterAssets(async (directory) => {
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      items: [
        {
          words: [
            { meaning: 'In (the) name', grammar: { status: 'available' } },
          ],
        },
      ],
    })
  })
})

it('returns word meanings with grammar temporarily unavailable for an altered compressed asset', async () => {
  await withChapterAssets(async (directory, assets) => {
    const compressed = gzipSync(
      Buffer.from(assets.raw.toString().replace('سمو', 'جعل')),
    )
    await writeFile(join(directory, 'morphology/1.json.gz'), compressed)
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: assets.manifest.chapters.map((chapter) => ({
          ...chapter,
          compressedBytes: compressed.length,
        })),
      }),
    )
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      items: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  })
})

it('reports grammar temporarily unavailable when the decoded chapter checksum differs', async () => {
  await withChapterAssets(async (directory, assets) => {
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: assets.manifest.chapters.map((chapter) => ({
          ...chapter,
          sha256: '0'.repeat(64),
        })),
      }),
    )
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      items: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  })
})

it('keeps meanings when decoded chapter content exceeds its declared size', async () => {
  await withChapterAssets(async (directory, assets) => {
    const raw = Buffer.from(
      JSON.stringify({ ...buildBismiChapter(), padding: 'x'.repeat(1000) }),
    )
    const compressed = gzipSync(raw)
    await writeFile(join(directory, 'morphology/1.json.gz'), compressed)
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: assets.manifest.chapters.map((chapter) => ({
          ...chapter,
          compressedBytes: compressed.length,
          compressedSha256: createHash('sha256')
            .update(compressed)
            .digest('hex'),
          sha256: createHash('sha256').update(raw).digest('hex'),
        })),
      }),
    )
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      items: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  })
})

it('reports grammar temporarily unavailable when the declared decoded size is too large', async () => {
  await withChapterAssets(async (directory, assets) => {
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: assets.manifest.chapters.map((chapter) => ({
          ...chapter,
          decodedBytes: chapter.decodedBytes + 1,
        })),
      }),
    )
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      items: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  })
})

it('reports grammar temporarily unavailable when the declared compressed size differs', async () => {
  await withChapterAssets(async (directory, assets) => {
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: assets.manifest.chapters.map((chapter) => ({
          ...chapter,
          compressedBytes: chapter.compressedBytes + 1,
        })),
      }),
    )
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      items: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  })
})

it('rejects manifest metadata for a decoded chapter larger than 3 MB', async () => {
  await withChapterAssets(async (directory, assets) => {
    const raw = Buffer.concat([
      assets.raw,
      Buffer.alloc(3_000_001 - assets.raw.length, 32),
    ])
    const compressed = gzipSync(raw)
    await writeFile(join(directory, 'morphology/1.json.gz'), compressed)
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: [
          {
            chapter: 1,
            decodedBytes: raw.length,
            compressedBytes: compressed.length,
            sha256: createHash('sha256').update(raw).digest('hex'),
            compressedSha256: createHash('sha256')
              .update(compressed)
              .digest('hex'),
          },
        ],
      }),
    )
    const load = createBundledMorphologyReader(
      readFile,
      pathToFileURL(`${directory}/`),
    )
    await expect(load(1, new AbortController().signal)).rejects.toMatchObject({
      name: 'ZodError',
      issues: [
        expect.objectContaining({
          code: 'too_big',
          path: ['chapters', 0, 'decodedBytes'],
          maximum: 3_000_000,
        }),
      ],
    })
  })
})

it('rejects the grammar read after cancellation during the manifest read', async () => {
  await withChapterAssets(async (directory) => {
    const controller = new AbortController()
    const files = vi.fn(async (path: URL) => {
      const bytes = await readFile(path)
      controller.abort()
      return bytes
    })
    const load = createBundledMorphologyReader(
      files,
      pathToFileURL(`${directory}/`),
    )
    await expect(load(1, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(files).toHaveBeenCalledTimes(1)
  })
})

it('rejects an already cancelled grammar request before reading assets', async () => {
  await withChapterAssets(async (directory) => {
    const controller = new AbortController()
    controller.abort()
    const files = vi.fn(readFile)
    const load = createBundledMorphologyReader(
      files,
      pathToFileURL(`${directory}/`),
    )
    await expect(load(1, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(files).not.toHaveBeenCalled()
  })
})

it('returns available bundled grammar through the registered function', async () => {
  await withChapterAssets(async (directory) => {
    const registered =
      Promise.withResolvers<(request: Request) => Promise<Response>>()
    const environment: Readonly<Record<string, string>> = {
      QF_CLIENT_ID: 'test-client',
      QF_CLIENT_SECRET: 'test-secret',
      QF_ENV: 'prelive',
      QF_ALLOWED_ORIGINS: origin,
    }
    const packagedRoot = new URL('../data/', import.meta.url)
    const fixtureRoot = pathToFileURL(`${directory}/`)
    mockProviderRequests(buildProviderVerseResponse())
    vi.stubGlobal('Deno', {
      env: { get: (name: string) => environment[name] },
      serve: (handler: (request: Request) => Promise<Response>) =>
        registered.resolve(handler),
      readFile: (path: URL) => {
        if (!path.href.startsWith(packagedRoot.href))
          throw new Error('Unexpected bundled file path')
        return readFile(
          new URL(path.href.slice(packagedRoot.href.length), fixtureRoot),
        )
      },
    })
    try {
      // The entry point reads its environment once during module evaluation.
      vi.resetModules()
      await import('../index.ts')
      const handler = await registered.promise
      const response = await handler(
        new Request(
          'https://example.com/functions/v1/quran-reader/v3/chapters/1/verses?include=words,grammar,lane,mufradat',
          { headers: { Origin: origin } },
        ),
      )
      expect(await response.json()).toMatchObject({
        items: [
          {
            words: [
              { meaning: 'In (the) name', grammar: { status: 'available' } },
            ],
          },
        ],
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

it.each(['identity', 'segments', 'spelling'])(
  'returns word meanings with grammar temporarily unavailable for invalid corpus %s',
  async (corruption) => {
    const chapter = buildBismiChapter()
    const analysis = chapter.words['1:1:1']
    if (!analysis) throw new Error('Expected the imported occurrence')
    const altered = {
      ...chapter,
      words: {
        '1:1:1': {
          ...analysis,
          arabic: corruption === 'spelling' ? 'wrong text' : analysis.arabic,
          segments:
            corruption === 'segments'
              ? [...analysis.segments, ...analysis.segments]
              : analysis.segments.map((segment) => ({
                  ...segment,
                  id: corruption === 'identity' ? '1:1:2:1' : segment.id,
                })),
        },
      },
    }
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      { readMorphology: async () => altered },
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      items: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  },
)
