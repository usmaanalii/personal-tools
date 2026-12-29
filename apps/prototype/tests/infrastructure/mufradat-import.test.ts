import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MufradatEntrySchema } from '@scratch-pages/api-contracts/quran'
import { reviewedMufradatEntries } from '../../data/mufradat/reviewed-entries.test-data'
import { createReaderBundleTest } from './test-utils/reader-bundle'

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

it('rejects candidate exports inside a release directory', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-path-'))

  try {
    expect(() =>
      execFileSync(
        'python3',
        [
          importer,
          '--expanded',
          '--output',
          output,
          '--candidate-output',
          join(output, 'entries'),
        ],
        { stdio: 'pipe' },
      ),
    ).toThrow(/separate candidate directory/)
    expect(await readdir(output)).toEqual([])
  } finally {
    await rm(output, { recursive: true, force: true })
  }
}, 30_000)

describe('conservative Mufradat release', () => {
  let output: string

  beforeAll(async () => {
    output = await mkdtemp(join(tmpdir(), 'mufradat-release-'))

    execFileSync('python3', [importer, '--expanded', '--output', output], {
      timeout: 30_000,
    })
  }, 30_000)

  afterAll(async () => {
    if (output) await rm(output, { recursive: true, force: true })
  })

  it('strips trailing chapter labels from the reading text and keeps the original source', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l5393.json'), 'utf8')),
    )

    expect(entry.raw).toContain('كتاب الذال')
    expect(entry.paragraphs.join(' ')).not.toContain('كتاب الذال')
    expect(entry.paragraphs.join(' ')).toContain('ضعف')
  })

  it('removes the stray digit before هل يستطيع while preserving the original and highlight offsets', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l9503.json'), 'utf8')),
    )

    expect(entry.raw).toContain('6 هل يستطيع')
    expect(entry.paragraphs.join(' ')).toContain('( هل يستطيع')
    expect(entry.mentions?.length).toBeGreaterThan(0)

    for (const mention of entry.mentions ?? []) {
      expect(
        entry.paragraphs[mention.paragraph]?.slice(
          mention.offset,
          mention.offset + mention.word.length,
        ),
      ).toBe(mention.word)
    }
  })

  it('removes the unmatched closing parenthesis after the corroborated quotation in أخذ', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l289.json'), 'utf8')),
    )

    expect(entry.raw).toContain('PageV01P012 )')
    expect(entry.paragraphs.join(' ')).toContain('الناس بظلمهم فتخصيص')
  })

  it('locates ادعوني أستجب لكم without assigning the next two words a verse', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l3102.json'), 'utf8')),
    )

    expect(entry.quotes).toContainEqual({
      text: 'ادعوني أستجب لكم',
      positions: ['40:60:3', '40:60:4', '40:60:5'],
    })
    expect(entry.quotes?.some((quote) => quote.text === 'فليستجيبوا لي')).toBe(
      false,
    )
    expect(entry.paragraphs.join(' ')).toContain(
      'ادعوني أستجب لكم فليستجيبوا لي',
    )
    expect(entry.raw).toContain('لكم > @QB@')
  })

  it('keeps the cited passages in أي and رأى without their stray closing marks', async () => {
    for (const [id, passage] of [
      ['jk-l951', 'فلا عدوان علي والآية'],
      ['jk-l6391', 'ترى الذين كذبوا على الله وقوله'],
    ] as const) {
      const entry = MufradatEntrySchema.parse(
        JSON.parse(
          await readFile(join(output, 'entries', `${id}.json`), 'utf8'),
        ),
      )

      expect(entry.paragraphs.join(' ')).toContain(passage)
      expect(entry.raw).toContain(' )')
    }
  })

  it('separates the verse of poetry from the following prose in نزل and preserves the source', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'entries/jk-l15066.json'), 'utf8'),
      ),
    )

    expect(entry.raw).toContain('غير نازلة % % والنزالة')
    expect(entry.paragraphs.join(' ')).toContain('غير نازلة ) والنزالة')
    expect(entry.paragraphs.join(' ')).toContain('بما كانوا يفسقون والفرق')
  })

  it('omits both review queues from the index and files while retaining the reviewed entries', async () => {
    const [files, index, manifest] = await Promise.all([
      readdir(join(output, 'entries')),
      readFile(join(output, 'index.json'), 'utf8'),
      readFile(join(output, 'manifest.json'), 'utf8'),
    ])

    expect(files).toHaveLength(1537)
    expect(files).toContain('jk-l7446.json')
    expect(index).toContain('"jk-l7446"')

    for (const id of ['jk-l12807', 'jk-l9911', 'jk-l15848']) {
      expect(files).not.toContain(`${id}.json`)
      expect(index).not.toContain(JSON.stringify(id))
      expect(manifest).not.toContain(`${id}.json`)
    }
  })
})

describe('expanded Mufradat import', () => {
  let output: string

  beforeAll(async () => {
    output = await mkdtemp(join(tmpdir(), 'mufradat-expanded-'))
    execFileSync(
      'python3',
      [
        importer,
        '--expanded',
        '--output',
        join(output, 'release'),
        '--candidate-output',
        output,
      ],
      {
        timeout: 30_000,
      },
    )
  }, 30_000)

  afterAll(async () => {
    if (output) await rm(output, { recursive: true, force: true })
  })

  it('uses the page already reached on the shared line before جب', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l2540.json'), 'utf8')),
    )

    expect(entry.pages).toEqual(['PageV01P084'])
    expect(entry.raw).toMatch(/^جب :/)
  })

  it('discloses automatic matching in the distributed notice', async () => {
    const notice = await readFile(join(output, 'release', 'NOTICE.txt'), 'utf8')

    expect(notice).toContain(
      'automatically extracted articles and candidate matches',
    )
  })

  it('highlights وزاد instead of the noun الزاد for the verb زاد', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l6616.json'), 'utf8')),
    )

    expect(entry.paragraphs.join(' ')).toContain('الزاد')
    expect(
      entry.mentions?.filter((item) => item.lemma === 'زَادَ'),
    ).toMatchObject([{ word: 'وزاد' }])
  })

  it('imports the article for كلم from mid-line without the preceding quotation', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'entries/jk-l13507.json'), 'utf8'),
      ),
    )

    expect(entry.headword).toBe('كلم')
    expect(entry.paragraphs[0]).toMatch(/^كلم : الكلم/)
    expect(entry.raw).not.toContain('فعسى أن تكرهوا')
  })

  it('matches literal roots and rootless stems including both sides of the joint heading', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).toMatchObject({
      roots: { ملك: ['jk-l14543'], كلم: ['jk-l13507'] },
      lemmas: { إِنّ: ['jk-l760'], أَن: ['jk-l760'] },
    })
  })

  it('recovers rootless headings with decomposed madda and final letter variants', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).toMatchObject({
      lemmas: {
        آدَم: ['jk-l342'],
        أَىّ: ['jk-l951'],
        لَدَي: ['jk-l13833'],
        سَبَإ: ['jk-l6811'],
      },
    })
  })

  it('keeps كأن separate from كان in rootless lookups', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).not.toMatchObject({ lemmas: { كَأَنّ: ['jk-l13678'] } })
  })

  it('matches hamza variants of roots while preserving the heading for شيء', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).toMatchObject({
      roots: { شيا: ['jk-l8334'], ارض: ['jk-l407'] },
    })
  })

  it('contracts doubled roots including ربب and ضرر', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).toMatchObject({
      roots: { ربب: ['jk-l5613'], ضرر: ['jk-l8972'] },
    })
  })

  it('matches دعا for دعو without promoting an inline brightness heading for سنو', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).toMatchObject({ roots: { دعو: ['jk-l5204'] } })
    expect(index).not.toHaveProperty('roots.سنو')
  })

  it('does not convert a final hamza into a weak alif for جزي or ردي', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).not.toHaveProperty('roots.جزي')
    expect(index).not.toHaveProperty('roots.ردي')
  })

  it('keeps year and brightness separate under سنو and finds كان from its lemma', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).toMatchObject({
      lemmas: { سَنَة: ['jk-l7506'], سَنَا: ['jk-l7503'], كَانَ: ['jk-l13678'] },
    })
    expect(index).not.toHaveProperty('lemmas.سِنِين')
  })

  it('matches definite article headings for ألم and تيه', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).toMatchObject({
      roots: { الم: ['jk-l572'], تيه: ['jk-l2310'] },
    })
  })

  it('uses a located quotation with the same root to connect جَزَىٰ to جزاء and not جزأ', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).toMatchObject({ lemmas: { جَزَىٰ: ['jk-l2802'] } })
  })

  it('links لبث to the conflicting title لبت only with opening and quotation support', async () => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).toMatchObject({ lemmas: { لَبِثَ: ['jk-l13726'] } })
    expect(index).not.toHaveProperty('roots.خزن')
  })

  it('locates the continuous quotation from 75:22 into 75:23 under إلى', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l594.json'), 'utf8')),
    )

    expect(entry.quotes).toContainEqual({
      text: 'وجوه يومئذ ناضرة إلى ربها ناظرة',
      positions: [
        '75:22:1',
        '75:22:2',
        '75:22:3',
        '75:23:1',
        '75:23:2',
        '75:23:3',
      ],
    })
  })

  it('finds the hamza variant in لقد جئت شيئا فريا at 19:27', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'entries/jk-l11620.json'), 'utf8'),
      ),
    )

    expect(
      entry.quotes?.some((quote) => quote.positions.includes('19:27:8')),
    ).toBe(true)
  })

  it('recovers الم ذلك الكتاب across the chapter opening with an optional dagger alif', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'entries/jk-l13005.json'), 'utf8'),
      ),
    )

    expect(entry.quotes).toContainEqual({
      text: 'الم ذلك الكتاب',
      positions: ['2:1:1', '2:2:1', '2:2:2'],
    })
  })

  it('recovers small yāʾ and silent letters in the quotation about إبراهيم at 2:133', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l105.json'), 'utf8')),
    )

    expect(
      entry.quotes?.some(
        (quote) =>
          quote.positions.includes('2:133:17') &&
          quote.text.includes('إبراهيم'),
      ),
    ).toBe(true)
  })

  it('locates the two initial hamzas in أأنت قلت at 5:116', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l289.json'), 'utf8')),
    )

    expect(
      entry.quotes?.some(
        (quote) =>
          quote.positions.includes('5:116:7') &&
          quote.text.startsWith('أأنت قلت'),
      ),
    ).toBe(true)
  })

  it('locates الكتاب in explanatory prose after the quoted الم ذلك الكتاب', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'entries/jk-l13005.json'), 'utf8'),
      ),
    )

    const mention = entry.mentions?.find((item) => item.lemma === 'كِتَٰب')

    expect(mention?.word).toBe('الكتاب')
    expect(mention?.kind).toBe('lemma')
    expect(mention?.offset).toBe(1472)
  })

  it('keeps the different initial hamzas of آتى and أتى separate in prose', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l159.json'), 'utf8')),
    )

    expect(entry.mentions?.filter((item) => item.lemma === 'آتَى')).toEqual([])
  })

  it('retains medial alif in سَمَآء when searching for سماء', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l7446.json'), 'utf8')),
    )

    expect(entry.mentions?.find((item) => item.lemma === 'سَمَآء')?.word).toBe(
      'سماء',
    )
  })

  it('finds الصلاة for صَلَوٰة in prose without matching the title صلا', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l8737.json'), 'utf8')),
    )

    expect(entry.mentions?.find((item) => item.lemma === 'صَلَوٰة')?.word).toBe(
      'الصلاة',
    )
  })

  it('finds رحمن under رحم when the dagger alif is unwritten in ordinary prose', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l5840.json'), 'utf8')),
    )

    expect(entry.mentions?.find((item) => item.lemma === 'رَّحْمَٰن')?.word).toBe(
      'رحمن',
    )
  })

  it('requires a definite article for the two-letter doubled noun رب', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l5613.json'), 'utf8')),
    )

    expect(entry.mentions?.find((item) => item.lemma === 'رَبّ')?.word).toBe(
      'الرب',
    )
  })

  it('withholds doubled-word shortcuts when the morphology root is غوي', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'entries/jk-l11317.json'), 'utf8'),
      ),
    )

    expect(entry.mentions?.filter((item) => item.lemma === 'غَيّ')).toEqual([])
  })

  it('locates بالكلمات in كلم but excludes بالأكثر in marked poetry', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'entries/jk-l13507.json'), 'utf8'),
      ),
    )

    const poetry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'entries/jk-l13110.json'), 'utf8'),
      ),
    )

    expect(entry.mentions?.find((item) => item.lemma === 'كَلِمَٰت')?.word).toBe(
      'بالكلمات',
    )
    expect(poetry.mentions?.filter((item) => item.lemma === 'أَكْثَر')).toEqual([])
  })

  it('labels إخوان as a related form for أخ without guessing verb endings for دعا', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l303.json'), 'utf8')),
    )

    const verb = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l5204.json'), 'utf8')),
    )

    expect(entry.mentions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          lemma: 'أَخ',
          word: 'إخوان',
          kind: 'related',
        }),
      ]),
    )
    expect(verb.mentions?.filter((item) => item.lemma === 'دَعَا')).toEqual([])
  })

  it('rejects the verb فنفثت when both long vowels in the noun نَفَّاثَات would have to disappear', async () => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, 'entries/jk-l15442.json'), 'utf8'),
      ),
    )

    expect(entry.mentions?.filter((item) => item.lemma === 'نَّفَّٰثَٰت')).toEqual([])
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
      await readFile(join(output, 'release', 'coverage.json'), 'utf8'),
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

const itWithReviewedMufradat = createReaderBundleTest(
  'mufradat-reviewed-',
  (output) => {
    execFileSync('python3', [importer, '--output', output])
  },
)

itWithReviewedMufradat.for(reviewedMufradatEntries)(
  'preserves the reviewed text and source references for $headword',
  async (expected, { output }) => {
    const entry = MufradatEntrySchema.parse(
      JSON.parse(
        await readFile(join(output, `entries/${expected.id}.json`), 'utf8'),
      ),
    )

    expect(entry).toEqual(MufradatEntrySchema.parse(expected))
  },
)

itWithReviewedMufradat(
  'preserves poetry wording while removing OpenITI verse separators from the reading text',
  async ({ output }) => {
    const name = MufradatEntrySchema.parse(
      JSON.parse(await readFile(join(output, 'entries/jk-l7446.json'), 'utf8')),
    )

    expect(name.raw).toContain('سماؤه % % فريا')
    expect(name.paragraphs[1]).toBe(
      '( وأحمر كالديباج أما سماؤه فريا وأما أرضه فمحول )',
    )
  },
)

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

it.each([false, true])(
  'rejects a reviewed mapping without a reviewed range (expanded %s)',
  async (expanded) => {
    const directory = await mkdtemp(join(tmpdir(), 'mufradat-reference-'))

    try {
      const mappings = join(directory, 'mappings.json')

      await writeFile(
        mappings,
        JSON.stringify({
          entries: [],
          roots: { رحم: ['jk-l5840'] },
          lemmas: {},
        }),
      )

      expect(() =>
        execFileSync(
          'python3',
          [
            importer,
            ...(expanded ? ['--expanded'] : []),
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
  },
)

itWithReviewedMufradat(
  'indexes the reviewed Mufradat roots and lemma exceptions',
  async ({ output }) => {
    const index: unknown = JSON.parse(
      await readFile(join(output, 'index.json'), 'utf8'),
    )

    expect(index).toEqual({
      roots: { رحم: ['jk-l5840'], حمد: ['jk-l3990'], سمو: ['jk-l7446'] },
      lemmas: { ٱسْم: ['jk-l7446'], ٱللَّه: ['jk-l575'] },
    })
  },
)
