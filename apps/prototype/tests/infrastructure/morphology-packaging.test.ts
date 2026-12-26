import { expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { generateData } from 'edge-functions/quran-reader/assets/generate'
import { MorphologyChapterSchema } from 'edge-functions/quran-reader/morphology-data'
import { packageMorphology } from 'edge-functions/quran-reader/assets/package'
import {
  createBundledMorphologyReader,
  MorphologyAssetManifestSchema,
} from 'edge-functions/quran-reader/bundled-morphology'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { writePublication } from './test-utils/morphology-publication'

it('releases browser notices using the recorded published terms without distributing corpus chapter assets', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'morphology-notices-'))
  try {
    const command = fileURLToPath(
      new URL(
        '../../../../supabase/functions/quran-reader/assets/scripts/quran-data/import.mjs',
        import.meta.url,
      ),
    )
    execFileSync(
      process.execPath,
      [
        command,
        '--notices-only',
        '--require-publication',
        '--output',
        directory,
      ],
      { encoding: 'utf8', stdio: 'pipe' },
    )
    expect(await readdir(directory)).toEqual(['NOTICE.txt'])
    const notices = await readFile(join(directory, 'NOTICE.txt'), 'utf8')
    expect(notices).toContain('Copyright (C) 2011 Kais Dukes')
    expect(notices).toContain('Copyright (C) 2008-2009 Tanzil.info')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('refuses to prepare a browser directory containing old corpus assets without deleting them', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'morphology-stale-browser-'))
  try {
    await writeFile(
      join(directory, 'manifest.json'),
      'Previous corpus manifest',
    )
    await expect(
      generateData({ outputDirectory: directory, noticesOnly: true }),
    ).rejects.toThrow(
      'Move existing corpus assets out of the browser notices directory',
    )
    expect(await readFile(join(directory, 'manifest.json'), 'utf8')).toBe(
      'Previous corpus manifest',
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('packages release chapters using the supplied recorded permission evidence', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'morphology-release-terms-'))
  try {
    const permissionEvidence =
      'Published website-use terms: https://corpus.quran.com/download/'
    const publicationFile = await writePublication(
      directory,
      permissionEvidence,
    )
    const outputDirectory = join(directory, 'output')
    await packageMorphology({ outputDirectory, publicationFile })
    const manifest = JSON.parse(
      await readFile(join(outputDirectory, 'manifest.json'), 'utf8'),
    )
    expect(manifest).toMatchObject({
      preview: false,
      distributionStatus: permissionEvidence,
    })
    expect(MorphologyAssetManifestSchema.parse(manifest).chapters).toHaveLength(
      114,
    )
    const load = createBundledMorphologyReader(
      readFile,
      pathToFileURL(`${outputDirectory}/`),
    )
    expect(
      MorphologyChapterSchema.parse(await load(1, new AbortController().signal))
        .words['1:1:1']?.arabic,
    ).toBe('بِسْمِ')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('rejects backend packaging without a manifest when permission is unconfirmed', async () => {
  const directory = await mkdtemp(
    join(tmpdir(), 'morphology-backend-permission-'),
  )
  try {
    const publicationFile = await writePublication(directory, null)
    await expect(
      packageMorphology({ outputDirectory: directory, publicationFile }),
    ).rejects.toThrow('Converted-data publication requires confirmation')
    await expect(
      readFile(join(directory, 'manifest.json')),
    ).rejects.toMatchObject({ code: 'ENOENT' })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('creates a local preview package that the backend can read with pinned provenance', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'morphology-backend-preview-'))
  try {
    const publicationFile = await writePublication(directory, null)
    const report = await packageMorphology({
      outputDirectory: directory,
      preview: true,
      publicationFile,
    })
    expect(report.corpusChapters).toBe(114)
    const manifest: unknown = JSON.parse(
      await readFile(join(directory, 'manifest.json'), 'utf8'),
    )
    expect(MorphologyAssetManifestSchema.parse(manifest).chapters).toHaveLength(
      114,
    )
    expect(manifest).toMatchObject({
      preview: true,
      corpus: {
        version: '0.4',
        zipSha256:
          'fda26f87cc58b42fc992a3ad666a562805b636f34bcecb46326d048337ca7999',
      },
      distributionStatus: 'Converted-data publication requires confirmation',
    })
    const load = createBundledMorphologyReader(
      readFile,
      pathToFileURL(`${directory}/`),
    )
    expect(
      MorphologyChapterSchema.parse(await load(1, new AbortController().signal))
        .words['1:1:1']?.arabic,
    ).toBe('بِسْمِ')
    expect(await readFile(join(directory, 'NOTICE.txt'), 'utf8')).toContain(
      'Copyright (C) 2011 Kais Dukes',
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('records the pinned Foundation snapshot checksum in the backend manifest', async () => {
  const directory = await mkdtemp(
    join(tmpdir(), 'morphology-backend-reference-'),
  )
  try {
    await packageMorphology({ outputDirectory: directory, preview: true })
    const reference = await readFile(
      new URL(
        '../../../../supabase/functions/quran-reader/assets/data/quran/foundation-chapters-1-2.json',
        import.meta.url,
      ),
      'utf8',
    )
    expect(
      JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8')),
    ).toMatchObject({
      reference: {
        sha256: createHash('sha256').update(reference).digest('hex'),
      },
    })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('runs backend preview packaging from its documented command', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'morphology-backend-command-'))
  try {
    const command = fileURLToPath(
      new URL(
        '../../../../supabase/functions/quran-reader/assets/scripts/quran-data/package.mjs',
        import.meta.url,
      ),
    )
    const output = execFileSync(
      process.execPath,
      [command, '--preview', '--output', directory],
      { encoding: 'utf8' },
    )
    expect(JSON.parse(output).corpusChapters).toBe(114)
    expect(
      MorphologyAssetManifestSchema.parse(
        JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8')),
      ).compression,
    ).toBe('gzip')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
