import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { globSync } from 'node:fs'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { z } from 'zod'
import { createReaderBundleTest } from './test-utils/reader-bundle'

it('counts dictionary overlap by source and verified occurrence and hashes both reports', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lexicon-overlap-fixture-'))

  try {
    const lane = join(directory, 'lane.json')
    const mufradat = join(directory, 'mufradat.json')
    const output = join(directory, 'overlap.json')
    const inventory = {
      corpusSha256: 'a'.repeat(64),
      referenceSha256: 'b'.repeat(64),
      inventory: {
        words: 4,
        roots: 3,
        lemmas: 3,
        rootlessStems: 1,
        keylessStems: 1,
      },
    }
    const laneReport = JSON.stringify({
      ...inventory,
      wordAudit: {
        '1:1:1': { verified: true, association: 'source-associated' },
        '2:1:1': { verified: true, association: 'source-associated' },
        '2:1:2': { verified: true, association: 'unresolved' },
        '112:1:1': { verified: false, association: 'no-key' },
      },
    })
    const mufradatReport = JSON.stringify({
      ...inventory,
      wordAudit: {
        '1:1:1': { verified: true, association: 'source-associated' },
        '2:1:1': { verified: true, association: 'unresolved' },
        '2:1:2': { verified: true, association: 'source-associated' },
        '112:1:1': { verified: false, association: 'no-key' },
      },
    })

    await Promise.all([
      writeFile(lane, laneReport),
      writeFile(mufradat, mufradatReport),
    ])

    execFileSync('python3', [
      '../../supabase/functions/quran-reader/assets/scripts/quran-data/lexicon.py',
      '--lane',
      lane,
      '--mufradat',
      mufradat,
      '--output',
      output,
    ])

    expect(JSON.parse(await readFile(output, 'utf8'))).toMatchObject({
      source: { words: 4, both: 1, laneOnly: 1, mufradatOnly: 1, neither: 1 },
      verified: { words: 3, both: 1, laneOnly: 1, mufradatOnly: 1, neither: 0 },
      baqarah: { words: 2, both: 0, laneOnly: 1, mufradatOnly: 1, neither: 0 },
      reports: {
        laneSha256: createHash('sha256').update(laneReport).digest('hex'),
        mufradatSha256: createHash('sha256')
          .update(mufradatReport)
          .digest('hex'),
      },
    })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

const itWithDictionaries = createReaderBundleTest(
  'lexicon-release-',
  (directory) => {
    const lane = join(directory, 'functions/quran-reader/lane-data')
    const mufradat = join(directory, 'functions/quran-reader/mufradat-data')

    execFileSync('pnpm', ['lane:data', '--output', lane], { stdio: 'pipe' })
    execFileSync('pnpm', ['mufradat:data', '--output', mufradat], {
      stdio: 'pipe',
    })
  },
)

itWithDictionaries.beforeAll(async ({ output }) => {
  const reader = join(output, 'functions/quran-reader')

  await Promise.all([
    access(join(reader, 'lane-data/coverage.json')),
    access(join(reader, 'mufradat-data/coverage.json')),
  ])
}, 60_000)

itWithDictionaries(
  'reports dictionary overlap for every source word separately from occurrence-verified words',
  async ({ output: bundle }) => {
    const directory = await mkdtemp(join(tmpdir(), 'lexicon-overlap-'))

    try {
      const reader = join(bundle, 'functions/quran-reader')
      const output = join(directory, 'overlap.json')

      execFileSync(
        'python3',
        [
          '../../supabase/functions/quran-reader/assets/scripts/quran-data/lexicon.py',
          '--lane',
          join(reader, 'lane-data/coverage.json'),
          '--mufradat',
          join(reader, 'mufradat-data/coverage.json'),
          '--output',
          output,
        ],
        { stdio: 'pipe' },
      )

      const report: unknown = JSON.parse(await readFile(output, 'utf8'))

      expect(report).toMatchObject({
        source: {
          words: 77429,
          both: 51282,
          laneOnly: 16800,
          mufradatOnly: 3167,
          neither: 6180,
        },
        verified: { words: 5250 },
        baqarah: { words: 5221 },
        reports: {
          laneSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
          mufradatSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
        },
        words: {
          '2:3:8': {
            verified: true,
            lane: 'source-associated',
            mufradat: 'source-associated',
          },
          '112:3:1': { verified: false },
        },
      })
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  },
  30_000,
)

itWithDictionaries(
  'selects dictionary assets under 15 MB without coverage reports for quran-reader',
  async ({ output: directory }) => {
    const config = await readFile(
      new URL('../../../../supabase/config.toml', import.meta.url),
      'utf8',
    )

    const readerConfig = config
      .split(/^\[/m)
      .find((section) => section.startsWith('functions.quran-reader]'))
    const staticFiles = readerConfig?.match(
      /^static_files = (\[[^\]]*\])/m,
    )?.[1]

    if (!staticFiles) throw new Error('Missing quran-reader static files')

    const patterns = z
      .array(z.string())
      .parse(JSON.parse(staticFiles.replace(/,\s*\]$/u, ']')))
    const bundled = globSync(patterns, { cwd: directory })

    const bytes = await Promise.all(
      bundled.map(
        async (path) => (await readFile(join(directory, path))).byteLength,
      ),
    )

    expect(bundled).toContain('functions/quran-reader/lane-data/catalogue.json')
    expect(
      bundled.some((path) =>
        path.startsWith('functions/quran-reader/lane-data/packs/'),
      ),
    ).toBe(true)
    expect(bundled).toContain(
      'functions/quran-reader/mufradat-data/entries/jk-l13005.json',
    )
    expect(bundled.some((path) => path.endsWith('coverage.json'))).toBe(false)
    expect(bytes.reduce((total, value) => total + value, 0)).toBeLessThan(
      15_000_000,
    )
  },
  30_000,
)
