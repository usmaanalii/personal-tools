import { importCorpus } from '../../../../../apps/prototype/scripts/quran-data/corpus.ts'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

export function buildBismiChapter() {
  const chapter = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']
  if (!chapter) throw new Error('Expected the source example to import')
  return chapter
}

function buildChapterAssets() {
  const raw = Buffer.from(JSON.stringify(buildBismiChapter()))
  const compressed = gzipSync(raw)
  return {
    raw,
    compressed,
    manifest: {
      version: 1,
      compression: 'gzip',
      chapters: [
        {
          chapter: 1,
          sha256: createHash('sha256').update(raw).digest('hex'),
          compressedSha256: createHash('sha256')
            .update(compressed)
            .digest('hex'),
          decodedBytes: raw.length,
          compressedBytes: compressed.length,
        },
      ],
    },
  }
}

export async function withChapterAssets(
  run: (
    directory: string,
    assets: ReturnType<typeof buildChapterAssets>,
  ) => Promise<void>,
) {
  const directory = await mkdtemp(join(tmpdir(), 'quran-grammar-'))
  try {
    const assets = buildChapterAssets()
    await mkdir(join(directory, 'morphology'))
    await writeFile(join(directory, 'morphology/1.json.gz'), assets.compressed)
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify(assets.manifest),
    )
    await run(directory, assets)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
