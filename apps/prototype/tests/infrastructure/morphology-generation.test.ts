import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { generateData } from 'edge-functions/quran-reader/assets/generate'
import { writePublication } from './test-utils/morphology-publication'

it('exports the full lexicon inventory while distinguishing verified words from source-only occurrences', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lexicon-inventory-'))
  try {
    await generateData({
      outputDirectory: directory,
      referenceFile: fileURLToPath(
        new URL(
          '../../../../supabase/functions/quran-reader/assets/data/quran/foundation-chapters-1-2.json',
          import.meta.url,
        ),
      ),
    })
    const inventory: unknown = JSON.parse(
      await readFile(join(directory, 'lexicon-inventory.json'), 'utf8'),
    )
    expect(inventory).toMatchObject({
      version: 1,
      corpusSha256:
        'fda26f87cc58b42fc992a3ad666a562805b636f34bcecb46326d048337ca7999',
      roots: expect.arrayContaining(['نفق', 'كتب']),
      words: expect.arrayContaining([
        {
          key: '2:3:8',
          chapter: 2,
          verified: true,
          stems: [{ root: 'نفق', lemma: 'أَنفَقَ' }],
        },
        expect.objectContaining({
          key: '112:3:1',
          chapter: 112,
          verified: false,
          stems: [{ root: null, lemma: 'لَم' }],
        }),
      ]),
    })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('reproduces the first chapter and manifest with pinned provenance and source notices', async () => {
  const outputDirectory = await mkdtemp(join(tmpdir(), 'morphology-import-'))
  try {
    const publicationFile = await writePublication(outputDirectory, null)
    await generateData({ outputDirectory, publicationFile })
    const first = await readFile(
      join(outputDirectory, 'morphology/1.json'),
      'utf8',
    )
    const manifest = JSON.parse(
      await readFile(join(outputDirectory, 'manifest.json'), 'utf8'),
    )
    expect(manifest.corpus).toMatchObject({
      version: '0.4',
      zipSha256:
        'fda26f87cc58b42fc992a3ad666a562805b636f34bcecb46326d048337ca7999',
    })
    expect(
      manifest.sources.map((source: { licence: string }) => source.licence),
    ).toEqual([
      'GNU General Public License',
      'Creative Commons BY-ND 3.0 Unported',
    ])
    expect(manifest.distributionStatus).toBe(
      'Converted-data publication requires confirmation',
    )
    expect(manifest.chapters).toHaveLength(114)
    expect(manifest.chapters[0]).toMatchObject({
      chapter: 1,
      sha256: createHash('sha256').update(first).digest('hex'),
    })
    expect(JSON.parse(first).notices).toContain('Copyright (C) 2011 Kais Dukes')
    expect(JSON.parse(first).notices).toContain(
      'Copyright (C) 2008-2009 Tanzil.info',
    )
    expect(await readFile(join(outputDirectory, 'NOTICE.txt'), 'utf8')).toBe(
      JSON.parse(first).notices,
    )
    expect(
      JSON.parse(await readFile(join(outputDirectory, 'coverage.json'), 'utf8'))
        .referenceOccurrences,
    ).toBe(0)
    await generateData({ outputDirectory, publicationFile })
    expect(
      await readFile(join(outputDirectory, 'morphology/1.json'), 'utf8'),
    ).toBe(first)
    expect(
      JSON.parse(
        await readFile(join(outputDirectory, 'manifest.json'), 'utf8'),
      ),
    ).toEqual(manifest)
  } finally {
    await rm(outputDirectory, { recursive: true, force: true })
  }
}, 15_000)

it('rejects an altered source archive without writing a manifest', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'morphology-corrupt-'))
  try {
    const archive = join(directory, 'source.zip')
    await writeFile(archive, 'altered bytes')
    await expect(
      generateData({
        outputDirectory: join(directory, 'output'),
        sourceArchive: archive,
      }),
    ).rejects.toThrow('Source checksum mismatch')
    await expect(
      readFile(join(directory, 'output/manifest.json')),
    ).rejects.toMatchObject({ code: 'ENOENT' })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('records the exact reference snapshot checksum and reports its alignment gaps', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'morphology-reference-'))
  try {
    const referenceFile = join(directory, 'reference.json')
    const reference = JSON.stringify({
      sourceUrl: 'https://example.test/functions/v1/quran-reader/v2/verses',
      retrievedAt: '2026-11-05T09:00:00.000Z',
      words: [
        { chapter: 1, verse: 1, position: 1, arabic: 'بِسْمِ' },
        { chapter: 1, verse: 1, position: 2, arabic: 'different spelling' },
      ],
    })
    await writeFile(referenceFile, reference)
    const report = await generateData({
      outputDirectory: join(directory, 'output'),
      referenceFile,
    })
    expect(report.alignedOccurrences).toBe(1)
    expect(report.mismatchedOccurrences).toEqual(['1:1:2'])
    expect(report.unverifiedCorpusOccurrences).toBe(report.corpusWords - 1)
    const manifest = JSON.parse(
      await readFile(join(directory, 'output/manifest.json'), 'utf8'),
    )
    expect(manifest.reference).toEqual({
      sourceUrl: 'https://example.test/functions/v1/quran-reader/v2/verses',
      retrievedAt: '2026-11-05T09:00:00.000Z',
      sha256: createHash('sha256').update(reference).digest('hex'),
    })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('runs the documented offline import command into a chosen output directory', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'morphology-command-'))
  try {
    const command = fileURLToPath(
      new URL(
        '../../../../supabase/functions/quran-reader/assets/scripts/quran-data/import.mjs',
        import.meta.url,
      ),
    )
    const output = execFileSync(
      process.execPath,
      [command, '--output', directory],
      { encoding: 'utf8' },
    )
    expect(JSON.parse(output).corpusChapters).toBe(114)
    expect(
      JSON.parse(await readFile(join(directory, 'morphology/1.json'), 'utf8'))
        .words['1:1:1'].arabic,
    ).toBe('بِسْمِ')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('generates release data using the supplied recorded permission evidence', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'morphology-reviewed-terms-'))
  try {
    const permissionEvidence =
      'Published website-use terms: https://corpus.quran.com/download/'
    const publicationFile = await writePublication(
      directory,
      permissionEvidence,
    )
    const outputDirectory = join(directory, 'output')
    await generateData({
      outputDirectory,
      requirePublication: true,
      publicationFile,
    })
    expect(
      JSON.parse(await readFile(join(outputDirectory, 'manifest.json'), 'utf8'))
        .distributionStatus,
    ).toBe(permissionEvidence)
    expect(
      await readFile(join(outputDirectory, 'NOTICE.txt'), 'utf8'),
    ).toContain('Copyright (C) 2011 Kais Dukes')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('blocks release generation when recorded permission evidence is absent', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'morphology-publication-'))
  try {
    const publicationFile = await writePublication(directory, null)
    await expect(
      generateData({
        outputDirectory: directory,
        requirePublication: true,
        publicationFile,
      }),
    ).rejects.toThrow('Converted-data publication requires confirmation')
    await expect(
      readFile(join(directory, 'manifest.json')),
    ).rejects.toMatchObject({ code: 'ENOENT' })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
