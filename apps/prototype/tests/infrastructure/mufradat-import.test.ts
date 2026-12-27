import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MufradatEntrySchema } from '@scratch-pages/api-contracts/quran'
import { reviewedMufradatEntries } from '../../data/mufradat/reviewed-entries.test-data'

const importer = fileURLToPath(
  new URL(
    '../../../../supabase/functions/quran-reader/assets/scripts/quran-data/import-mufradat.py',
    import.meta.url,
  ),
)

it('validates an exact inspected opening for a genuine colonless lexical heading', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-opening-'))
  try {
    const mappings = join(output, 'mappings.json')
    await writeFile(
      mappings,
      JSON.stringify({
        entries: [
          {
            start: 13340,
            end: 13417,
            headword: 'كفر',
            next: 'كفل',
            opening:
              '# كفر الكفر في اللغة ستر الشيء : ووصف الليل بالكافر لستره الأشخاص ،',
          },
        ],
        roots: { كفر: ['jk-l13340'] },
        lemmas: {},
      }),
    )
    execFileSync('python3', [
      importer,
      '--mappings',
      mappings,
      '--output',
      join(output, 'data'),
    ])
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'data/entries/jk-l13340.json'), 'utf8'),
      ),
    )
    expect(entry).toMatchObject({
      id: 'jk-l13340',
      headword: 'كفر',
      startLine: 13340,
      endLine: 13417,
    })
    expect(entry.raw).toMatch(/^# كفر الكفر في اللغة ستر الشيء :/)
    expect(entry.raw).not.toContain('# كفل :')
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})

it('rejects an explicit opening whose printed headword differs from the catalogue', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-wrong-opening-'))
  try {
    const mappings = join(output, 'mappings.json')
    await writeFile(
      mappings,
      JSON.stringify({
        entries: [
          {
            start: 13340,
            end: 13417,
            headword: 'كتب',
            next: 'كفل',
            opening:
              '# كفر الكفر في اللغة ستر الشيء : ووصف الليل بالكافر لستره الأشخاص ،',
          },
        ],
        roots: { كتب: ['jk-l13340'] },
        lemmas: {},
      }),
    )
    expect(() =>
      execFileSync(
        'python3',
        [importer, '--mappings', mappings, '--output', join(output, 'data')],
        { stdio: 'pipe' },
      ),
    ).toThrow(/Entry boundary mismatch/)
    expect(await readdir(output)).not.toContain('data')
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})

it('validates the exact next opening when the following lexical heading has no colon', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-next-opening-'))
  try {
    const mappings = join(output, 'mappings.json')
    await writeFile(
      mappings,
      JSON.stringify({
        entries: [
          {
            start: 1688,
            end: 1698,
            headword: 'بقر',
            next: 'بقل',
            nextOpening:
              '# بقل قوله تعالى : @QB@ بقلها وقثائها @QE@ البقل ما لا ينبت أصله وفرعه',
          },
        ],
        roots: { بقر: ['jk-l1688'] },
        lemmas: {},
      }),
    )
    execFileSync('python3', [
      importer,
      '--mappings',
      mappings,
      '--output',
      join(output, 'data'),
    ])
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'data/entries/jk-l1688.json'), 'utf8'),
      ),
    )
    expect(entry).toMatchObject({
      id: 'jk-l1688',
      headword: 'بقر',
      endLine: 1698,
    })
    expect(entry.raw).not.toContain('# بقل')
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})

describe('expanded Mufradat import', () => {
  let output: string

  beforeAll(async () => {
    output = await mkdtemp(join(tmpdir(), 'mufradat-expanded-'))
    execFileSync('python3', [importer, '--expanded', '--output', output], {
      timeout: 30_000,
    })
  }, 30_000)

  afterAll(async () => {
    if (output) await rm(output, { recursive: true, force: true })
  })

  it('imports the inspected Al-Baqarah expansion while preserving the original lemma exceptions', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )
    expect(index).toMatchObject({
      roots: {
        كتب: ['jk-l13005'],
        رزق: ['jk-l5926'],
        نفق: ['jk-l15505'],
        علم: ['jk-l10519'],
      },
      lemmas: { ٱسْم: ['jk-l7446'], ٱللَّه: ['jk-l575'] },
    })
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'entries/jk-l15505.json'), 'utf8'),
      ),
    )
    expect(entry).toMatchObject({
      id: 'jk-l15505',
      headword: 'نفق',
      startLine: 15505,
      endLine: 15522,
    })
    expect(entry.raw).toContain('# نفق :')
    expect(entry.raw).not.toContain('# نفل :')
  })

  it('indexes reviewed entries for exact rootless particle lemmas', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )
    expect(index).toMatchObject({
      lemmas: {
        إِلَىٰ: ['jk-l594'],
        لَا: ['jk-l14106'],
        لَم: ['jk-l13969'],
        ثُمّ: ['jk-l2442'],
        حَتَّىٰ: ['jk-l3241'],
        هَل: ['jk-l16834'],
      },
    })
  })

  it('indexes weak and hamza roots and imports the reviewed صلا entry', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )
    expect(index).toMatchObject({
      roots: {
        امن: ['jk-l717'],
        يقن: ['jk-l17063'],
        صلو: ['jk-l8737'],
        هدي: ['jk-l16632'],
      },
    })
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l8737.json'), 'utf8')),
    )
    expect(entry).toMatchObject({
      headword: 'صلا',
      startLine: 8737,
      endLine: 8773,
    })
    expect(entry.raw).toContain('الصلاة')
  })

  it('reports coverage totals, sampled associations and unresolved roots', async () => {
    const report: unknown = JSON.parse(
      await readFile(join(output, 'coverage.json'), 'utf8'),
    )
    expect(report).toMatchObject({
      inventory: { words: 77429, roots: 1642, lemmas: 4817 },
      baseline: { baqarah: { words: 5221, matchedWords: 279 } },
      wordAudit: {
        '2:3:8': { verified: true, association: 'source-associated' },
        '112:3:1': { verified: false, association: 'source-associated' },
      },
      roots: {
        mapped: expect.arrayContaining([
          'حزن',
          'بصر',
          'رسل',
          'كفر',
          'مرض',
          'يتم',
          'ريب',
        ]),
        unresolved: expect.arrayContaining([
          expect.objectContaining({ key: 'خزن' }),
        ]),
      },
    })
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )
    expect(index).toMatchObject({
      roots: {
        حزن: ['jk-l3508'],
        بقر: ['jk-l1688'],
        بعد: ['jk-l1592', 'jk-l1605'],
      },
    })
    expect(await readdir(join(output, 'entries'))).not.toContain(
      'jk-l4488.json',
    )
  })
})

it('imports an explicitly reviewed final entry ending at the pinned source EOF', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-eof-'))
  try {
    const mappings = join(output, 'mappings.json')
    await writeFile(
      mappings,
      JSON.stringify({
        entries: [{ start: 17109, end: 17110, headword: 'ياء', next: null }],
        roots: {},
        lemmas: {},
      }),
    )
    execFileSync('python3', [
      importer,
      '--mappings',
      mappings,
      '--output',
      join(output, 'data'),
    ])
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'data/entries/jk-l17109.json'), 'utf8'),
      ),
    )
    expect(entry).toMatchObject({
      headword: 'ياء',
      startLine: 17109,
      endLine: 17110,
      pages: ['PageV01P553', 'PageV01P554'],
    })
    expect(entry.raw).toContain('PageV01P554')
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})

it('rejects an internal prose heading that overlaps its containing lexical entry before publishing data', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-overlap-'))
  try {
    const mappings = join(output, 'mappings.json')
    await writeFile(
      mappings,
      JSON.stringify({
        entries: [
          { start: 6273, end: 6288, headword: 'ريب', next: 'روح' },
          { start: 6280, end: 6288, headword: 'ومثله', next: 'روح' },
        ],
        roots: { ريب: ['jk-l6273'] },
        lemmas: {},
      }),
    )
    expect(() =>
      execFileSync(
        'python3',
        [importer, '--mappings', mappings, '--output', join(output, 'data')],
        { stdio: 'pipe' },
      ),
    ).toThrow(/Overlapping entry ranges/)
    expect(await readdir(output)).not.toContain('data')
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})

it.each(reviewedMufradatEntries)(
  'preserves the reviewed text and source references for $headword',
  async (expected) => {
    const output = await mkdtemp(join(tmpdir(), 'mufradat-'))
    try {
      execFileSync('python3', [importer, '--output', output])
      const entry = MufradatEntrySchema.parse(
        JSON.parse(
          await readFile(join(output, `entries/${expected.id}.json`), 'utf8'),
        ),
      )
      expect(entry).toEqual(MufradatEntrySchema.parse(expected))
    } finally {
      await rm(output, { recursive: true, force: true })
    }
  },
)

it('preserves poetry wording while removing OpenITI verse separators from the reading text', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-poetry-'))
  try {
    execFileSync('python3', [importer, '--output', output])
    const name = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l7446.json'), 'utf8')),
    )
    expect(name.raw).toContain('سماؤه % % فريا')
    expect(name.paragraphs[1]).toBe(
      '( وأحمر كالديباج أما سماؤه فريا وأما أرضه فمحول )',
    )
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})

it('removes entries that are no longer in the reviewed set', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-rebuild-'))
  try {
    execFileSync('python3', [importer, '--output', output])
    await writeFile(join(output, 'entries/jk-l99999.json'), 'stale')
    execFileSync('python3', [importer, '--output', output])
    expect((await readdir(join(output, 'entries'))).toSorted()).toEqual([
      'jk-l3990.json',
      'jk-l575.json',
      'jk-l5840.json',
      'jk-l7446.json',
    ])
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})

it('rejects an entry that extends into the next headword', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mufradat-review-'))
  try {
    const mappings = join(directory, 'mappings.json')
    await writeFile(
      mappings,
      JSON.stringify({
        entries: [{ start: 5840, end: 5861, headword: 'رحم', next: 'رخا' }],
        roots: { رحم: ['jk-l5840'] },
        lemmas: {},
      }),
    )
    expect(() =>
      execFileSync(
        'python3',
        [
          importer,
          '--mappings',
          mappings,
          '--output',
          join(directory, 'output'),
        ],
        { stdio: 'pipe' },
      ),
    ).toThrow(/Entry boundary mismatch/)
    expect(await readdir(directory)).toEqual(['mappings.json'])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('rejects a mapping to an entry that was not imported', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mufradat-reference-'))
  try {
    const mappings = join(directory, 'mappings.json')
    await writeFile(
      mappings,
      JSON.stringify({ entries: [], roots: { رحم: ['jk-l5840'] }, lemmas: {} }),
    )
    expect(() =>
      execFileSync(
        'python3',
        [
          importer,
          '--mappings',
          mappings,
          '--output',
          join(directory, 'output'),
        ],
        { stdio: 'pipe' },
      ),
    ).toThrow(/Mapping references an absent entry/)
    expect(await readdir(directory)).toEqual(['mappings.json'])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('maps name and Allah spellings to their reviewed entries', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-matches-'))
  try {
    execFileSync('python3', [importer, '--output', output])
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )
    expect(index).toEqual({
      roots: { رحم: ['jk-l5840'], حمد: ['jk-l3990'], سمو: ['jk-l7446'] },
      lemmas: { ٱسْم: ['jk-l7446'], ٱللَّه: ['jk-l575'] },
    })
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})
