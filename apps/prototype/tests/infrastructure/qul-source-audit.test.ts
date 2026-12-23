import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'

const audit = fileURLToPath(
  new URL('../../scripts/qul/audit.py', import.meta.url),
)
const samples = [1, 2, 3, 302, 604]
const prepare = fileURLToPath(
  new URL('../../scripts/qul/prepare.py', import.meta.url),
)

function writeFixtureFonts(
  path: string,
  font: Buffer,
  pages: readonly number[],
) {
  const result = spawnSync('python3', [
    '-c',
    [
      'import sys',
      'from zipfile import ZipFile',
      'with ZipFile(sys.argv[1], "w") as fonts:',
      '    for page in sys.argv[3:]:',
      '        fonts.writestr(f"p{page}.woff2", bytes.fromhex(sys.argv[2]))',
    ].join('\n'),
    path,
    font.toString('hex'),
    ...pages.map(String),
  ])

  expect(result.status).toBe(0)
}

async function withExports(
  check: (layout: string, glyphs: string) => void | Promise<void>,
) {
  const directory = await mkdtemp(join(tmpdir(), 'qul-source-audit-'))

  try {
    const layout = join(directory, 'layout.db')
    const glyphs = join(directory, 'glyphs.json')
    const db = new DatabaseSync(layout)
    db.exec(`
      CREATE TABLE info (name TEXT, number_of_pages INTEGER, lines_per_page INTEGER, font_name TEXT);
      INSERT INTO info VALUES ('Synthetic layout', 604, 15, 'Synthetic font');
      CREATE TABLE pages (page_number INTEGER, line_number INTEGER, line_type TEXT,
        is_centered INTEGER, first_word_id INTEGER, last_word_id INTEGER, surah_number INTEGER);
    `)

    const words = Object.fromEntries(
      samples.flatMap((page, index) => {
        const surah = index + 1
        const id = (index + 1) * 10
        const insert = db.prepare(
          'INSERT INTO pages VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        insert.run(page, 2, 'ayah', 0, id, id + 1, '')
        insert.run(page, 1, 'surah_name', 1, '', '', surah)

        return [2, 1].map((word) => {
          const location = `${surah}:1:${word}`

          return [
            location,
            {
              id: id + word - 1,
              surah: String(surah),
              ayah: '1',
              word: String(word),
              location,
              text: '',
            },
          ]
        })
      }),
    )
    db.close()
    await writeFile(glyphs, JSON.stringify(words))

    await check(layout, glyphs)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

it('reports coverage and provenance for the five layout samples joined by inclusive global IDs', async () => {
  await withExports((layout, glyphs) => {
    const result = spawnSync('python3', [audit, layout, glyphs], {
      encoding: 'utf8',
    })

    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual({
      layout: {
        name: 'Synthetic layout',
        pages: 604,
        linesPerPage: 15,
        fontName: 'Synthetic font',
        sha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      },
      glyphs: { sha256: expect.stringMatching(/^[a-f0-9]{64}$/) },
      samples: samples.map((page) => ({ page, lines: 2, glyphRecords: 2 })),
    })
  })
})

it.each([
  ['DELETE FROM pages WHERE page_number = 604', /Page 604: no layout lines/],
  [
    "UPDATE pages SET line_type = 'unknown' WHERE page_number = 1 AND line_number = 1",
    /Page 1, line 1: unknown line type/,
  ],
  [
    'UPDATE pages SET line_number = 3 WHERE page_number = 1 AND line_number = 2',
    /Page 1: expected line 2/,
  ],
  [
    'UPDATE pages SET first_word_id = 11, last_word_id = 10 WHERE page_number = 1 AND line_number = 2',
    /Page 1, line 2: invalid glyph range/,
  ],
  [
    'UPDATE pages SET last_word_id = 12 WHERE page_number = 1 AND line_number = 2',
    /Page 1, line 2: missing glyph ID 12/,
  ],
  [
    'UPDATE pages SET first_word_id = 10, last_word_id = 11 WHERE page_number = 2 AND line_number = 2',
    /Page 2, line 2: glyph range out of order/,
  ],
  [
    'UPDATE pages SET is_centered = 2 WHERE page_number = 1 AND line_number = 2',
    /Page 1, line 2: invalid centering/,
  ],
  [
    "UPDATE pages SET line_type = 'basmallah', is_centered = 0 WHERE page_number = 1 AND line_number = 1",
    /Page 1, line 1: basmallah must be centered/,
  ],
  [
    'UPDATE info SET number_of_pages = 605',
    /Expected a single 604-page layout/,
  ],
] as const)('rejects a layout with %s', async (change, problem) => {
  await withExports((layout, glyphs) => {
    const db = new DatabaseSync(layout)
    db.exec(change)
    db.close()

    const result = spawnSync('python3', [audit, layout, glyphs], {
      encoding: 'utf8',
    })

    expect(result.status).toBe(1)
    expect(result.stderr).toMatch(problem)
    expect(result.stdout).toBe('')
  })
})

it.each([
  ['"id":11', '"id":10', /Duplicate glyph ID 10/],
  [
    '"location":"1:1:1"',
    '"location":"1:1:9"',
    /Inconsistent glyph location 1:1:1/,
  ],
  ['"text":""', '"text":""', /Empty glyph text at 1:1:2/],
] as const)(
  'rejects a glyph export changed from %s to %s',
  async (from, to, problem) => {
    await withExports(async (layout, glyphs) => {
      const contents = await readFile(glyphs, 'utf8')
      await writeFile(glyphs, contents.replace(from, to))

      const result = spawnSync('python3', [audit, layout, glyphs], {
        encoding: 'utf8',
      })

      expect(result.status).toBe(1)
      expect(result.stderr).toMatch(problem)
      expect(result.stdout).toBe('')
    })
  },
)

it('prepares page 1 with its source order, spoken word and unselectable verse marker', async () => {
  await withExports(async (layout, glyphs) => {
    const { '1:1:1': first, '1:1:2': second } = JSON.parse(
      await readFile(glyphs, 'utf8'),
    )
    const arabic = join(layout, '..', 'arabic.json')
    const output = join(layout, '..', 'public')
    const fonts = join(layout, '..', 'fonts.zip')
    const font = Buffer.from('wOF2synthetic')
    writeFixtureFonts(fonts, font, [1])
    const glyph = first.text
    const word = 'بِسۡمِ'
    const marker = '١'
    await writeFile(
      arabic,
      JSON.stringify({
        '1:1:1': { ...first, text: word },
        '1:1:2': { ...second, text: marker },
      }),
    )

    const result = spawnSync(
      'python3',
      [prepare, layout, glyphs, arabic, fonts, output],
      { encoding: 'utf8' },
    )

    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(await readFile(join(output, 'p1.woff2'))).toEqual(font)
    expect(JSON.parse(await readFile(join(output, 'p1.json'), 'utf8'))).toEqual(
      {
        page: 1,
        fontIntegrity: `sha256-${createHash('sha256').update(font).digest('base64')}`,
        lines: [
          { type: 'surah_name', centered: true, surah: 1 },
          {
            type: 'ayah',
            centered: false,
            tokens: [
              { glyph, text: word, ref: '1:1:1' },
              { glyph, text: marker, ref: null },
            ],
          },
        ],
      },
    )
  })
})

it('keeps a word’s position within its verse when the verse continues on the next page', async () => {
  await withExports(async (layout) => {
    const db = new DatabaseSync(layout)
    db.exec(
      'UPDATE pages SET first_word_id = 12, last_word_id = 13 WHERE page_number = 2 AND line_number = 2; DELETE FROM pages WHERE page_number = 3; UPDATE pages SET page_number = 3 WHERE page_number = 1; UPDATE pages SET page_number = 4 WHERE page_number = 2',
    )
    db.close()
    const directory = join(layout, '..')
    const fonts = join(directory, 'fonts.zip')
    const output = join(directory, 'public')
    const glyphs = join(directory, 'split-glyphs.json')
    const arabic = join(directory, 'arabic.json')
    const words = ['بِسۡمِ', 'ٱللَّهِ', 'ٱلرَّحۡمَٰنِ', '١']
    const records = (text: (word: string) => string) =>
      Object.fromEntries(
        words.map((word, index) => {
          const position = String(index + 1)
          const location = `1:1:${position}`

          return [
            location,
            {
              id: 10 + index,
              surah: '1',
              ayah: '1',
              word: position,
              location,
              text: text(word),
            },
          ]
        }),
      )
    writeFixtureFonts(fonts, Buffer.from('wOF2synthetic'), [3, 4])
    await writeFile(glyphs, JSON.stringify(records(() => '')))
    await writeFile(arabic, JSON.stringify(records((word) => word)))

    const result = spawnSync(
      'python3',
      [prepare, layout, glyphs, arabic, fonts, output, '--pages', '3', '4'],
      { encoding: 'utf8' },
    )

    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(
      JSON.parse(await readFile(join(output, 'p4.json'), 'utf8')),
    ).toMatchObject({
      page: 4,
      lines: [
        { type: 'surah_name' },
        {
          type: 'ayah',
          tokens: [
            { ref: '1:1:3', text: words[2] },
            { ref: null, text: words[3] },
          ],
        },
      ],
    })
  })
})

it('leaves an existing publication intact when a later selected page has no font', async () => {
  await withExports(async (layout, glyphs) => {
    const output = join(layout, '..', 'public')
    const fonts = join(layout, '..', 'fonts.zip')
    const font = Buffer.from('wOF2original')
    writeFixtureFonts(fonts, font, [1])
    const run = (...selection: string[]) =>
      spawnSync(
        'python3',
        [prepare, layout, glyphs, glyphs, fonts, output, ...selection],
        { encoding: 'utf8' },
      )

    expect(run().status).toBe(0)
    writeFixtureFonts(fonts, Buffer.from('wOF2replacement'), [1])

    const result = run('--pages', '1', '2')

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('p2.woff2')
    expect(await readFile(join(output, 'p1.woff2'))).toEqual(font)
  })
})

it('rejects an out-of-order glyph range when preparing assets', async () => {
  await withExports((layout, glyphs) => {
    const db = new DatabaseSync(layout)
    db.exec(
      'UPDATE pages SET first_word_id = 10, last_word_id = 11 WHERE page_number = 2 AND line_number = 2',
    )
    db.close()

    const result = spawnSync(
      'python3',
      [
        prepare,
        layout,
        glyphs,
        glyphs,
        'unused.zip',
        'unused-output',
        '--pages',
        '1',
        '2',
      ],
      { encoding: 'utf8' },
    )

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Page 2, line 2: glyph range out of order')
  })
})
