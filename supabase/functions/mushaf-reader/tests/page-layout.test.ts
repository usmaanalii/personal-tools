import { expect, it } from 'vitest'
import { buildMushafEdition, buildMushafPages, buildPageOne } from '../page.ts'
import {
  buildEditionFixture,
  buildPageSources,
  buildRetainedFixture,
  buildSnapshot,
} from './test-utils/mushaf-snapshots'

it('joins all 29 selectable words in page order and retains seven non-selectable verse ends', () => {
  const { arabic, layout, words, hafs, core } = buildPageSources()

  const page = buildPageOne(
    buildSnapshot(
      { resourceGroup: 'mushafs', resourceId: 1 },
      [...layout].reverse(),
    ),
    buildSnapshot({ resourceGroup: 'mushafs', resourceId: 5 }, hafs),
    buildSnapshot({ resourceGroup: 'quran_core', resourceId: 1 }, core),
  )

  const tokens = page.lines.flatMap((line) => line.tokens)

  expect(tokens.filter((token) => token.kind === 'word')).toEqual(
    core.map((word, index) => ({
      kind: 'word',
      reference: word.location,
      glyph: words[index]?.text,
      arabic,
    })),
  )
  expect(tokens.filter((token) => token.kind === 'end')).toEqual(
    layout
      .filter((row) => row.char_type_name === 'end')
      .map((row) => ({
        kind: 'end',
        glyph: row.text,
        verseNumber: row.verse_id,
      })),
  )
})

it('rejects a page with two records claiming the same physical position', () => {
  const { layout, hafs, core } = buildPageSources()
  const duplicatePosition = layout.map((row) =>
    row.position_in_page === 2 ? { ...row, position_in_page: 1 } : row,
  )

  expect(() =>
    buildPageOne(
      buildSnapshot(
        { resourceGroup: 'mushafs', resourceId: 1 },
        duplicatePosition,
      ),
      buildSnapshot({ resourceGroup: 'mushafs', resourceId: 5 }, hafs),
      buildSnapshot({ resourceGroup: 'quran_core', resourceId: 1 }, core),
    ),
  ).toThrow()
})

it('rejects a page whose verse end was replaced by a duplicate selectable word', () => {
  const { layout, words, hafs, core } = buildPageSources()
  const first = words[0]
  if (!first) throw new Error('Missing first fixture word')
  const replacedEnd = layout.map((row) =>
    row.char_type_name === 'end' && row.verse_id === 1
      ? { ...first, position_in_page: row.position_in_page }
      : row,
  )

  expect(() =>
    buildPageOne(
      buildSnapshot({ resourceGroup: 'mushafs', resourceId: 1 }, replacedEnd),
      buildSnapshot({ resourceGroup: 'mushafs', resourceId: 5 }, hafs),
      buildSnapshot({ resourceGroup: 'quran_core', resourceId: 1 }, core),
    ),
  ).toThrow()
})

it('keeps a dense page word and its verse-end marker on their source lines', () => {
  const page = 302
  const reference = '18:75:1'
  const glyph = '\uFC41 \uFC42'
  const arabic = 'كَلِمَةٌ'
  const word = {
    record_type: 'mushaf_word',
    page_number: page,
    line_number: 2,
    position_in_page: 1,
    verse_id: 2215,
    position_in_verse: 1,
    word_id: 32_000,
    char_type_name: 'word',
    text: glyph,
  }
  const end = {
    ...word,
    line_number: 3,
    position_in_page: 2,
    position_in_verse: 2,
    word_id: word.word_id + 1,
    char_type_name: 'end',
    text: '\uFC43',
  }

  const pages = buildMushafPages(
    buildSnapshot({ resourceGroup: 'mushafs', resourceId: 1 }, [end, word]),
    buildSnapshot({ resourceGroup: 'mushafs', resourceId: 5 }, [
      { ...word, text: arabic },
    ]),
    buildSnapshot({ resourceGroup: 'quran_core', resourceId: 1 }, [
      {
        record_type: 'word',
        char_type_name: 'word',
        id: word.word_id,
        verse_id: word.verse_id,
        verse_key: '18:75',
        position: 1,
        location: reference,
      },
    ]),
  )

  expect(pages).toEqual([
    {
      number: page,
      lines: [
        {
          number: word.line_number,
          tokens: [{ kind: 'word', reference, glyph, arabic }],
        },
        {
          number: end.line_number,
          tokens: [{ kind: 'end', glyph: end.text, verseNumber: end.verse_id }],
        },
      ],
    },
  ])
})

it('rejects an incomplete set of pages as a full Mushaf edition', () => {
  const { layoutSnapshot, hafsSnapshot, coreSnapshot } = buildRetainedFixture()

  expect(() =>
    buildMushafEdition(layoutSnapshot, hafsSnapshot, coreSnapshot),
  ).toThrow('Quran Foundation Mushaf must cover all 604 pages')
})

it('rejects 604 populated pages when a canonical word is missing from the layout', () => {
  const { layoutSnapshot, hafsSnapshot, coreSnapshot } = buildEditionFixture()
  const omitted = {
    record_type: 'word',
    char_type_name: 'word',
    id: 999_999,
    verse_id: 999_999,
    verse_key: '114:6',
    position: 1,
    location: '114:6:1',
  }

  expect(() =>
    buildMushafEdition(layoutSnapshot, hafsSnapshot, {
      ...coreSnapshot,
      records: [...coreSnapshot.records, omitted],
    }),
  ).toThrow('Incomplete Quran Foundation word identities')
})

it('keeps a chapter heading and basmallah in their source slots across a page break', () => {
  const { layoutSnapshot, hafsSnapshot, coreSnapshot, arabicName } =
    buildEditionFixture()

  const edition = buildMushafEdition(layoutSnapshot, hafsSnapshot, coreSnapshot)
  const [before, after] = edition.slice(75, 77)

  expect(before?.decorations).toEqual([
    { number: 15, kind: 'heading', arabic: arabicName },
  ])
  expect(after?.decorations).toEqual([{ number: 1, kind: 'basmallah' }])
})
