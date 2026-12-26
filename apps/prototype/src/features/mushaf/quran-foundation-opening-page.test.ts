import { expect, it } from 'vitest'
import {
  makePageOneResponse,
  makeRetainedPageOne,
} from './quran-foundation.test-data'
import {
  parsePageOne,
  parseRetainedPageOne,
} from './quran-foundation-opening-page'

it('rejects hosted words without readable Arabic', () => {
  const invalid = makeRetainedPageOne('123')

  expect(() => parseRetainedPageOne(invalid)).toThrow(/Missing readable Arabic/)
})

it('rejects a hosted word whose canonical reference does not match its position', () => {
  const { lines } = makeRetainedPageOne('كلمة')
  const [firstLine, ...rest] = lines
  const [first, ...remaining] = firstLine?.tokens ?? []
  if (!firstLine || !first)
    throw new Error('The fixture requires an opening word')
  const invalid = {
    lines: [
      {
        ...firstLine,
        tokens: [{ ...first, reference: '1:1:2' }, ...remaining],
      },
      ...rest,
    ],
  }

  expect(() => parseRetainedPageOne(invalid)).toThrow(
    /Unexpected word reference/,
  )
})

it('rejects an incomplete hosted layout even when the supplied glyphs are correct', () => {
  const { lines } = makeRetainedPageOne('كلمة')
  const incomplete = { lines: lines.slice(0, -1) }

  expect(() => parseRetainedPageOne(incomplete)).toThrow(
    /Unexpected line layout/,
  )
})

it('rejects a hosted glyph assigned to the wrong opening-page position', () => {
  const { lines } = makeRetainedPageOne('كلمة')
  const [firstLine, ...rest] = lines
  const [first, second, ...remaining] = firstLine?.tokens ?? []
  if (!firstLine || !first || !second)
    throw new Error('The fixture requires two opening words')
  const invalid = {
    lines: [
      {
        ...firstLine,
        tokens: [{ ...first, glyph: second.glyph }, second, ...remaining],
      },
      ...rest,
    ],
  }

  expect(() => parseRetainedPageOne(invalid)).toThrow(/Unexpected glyph/)
})

it('groups Quran Foundation words and verse ends in their physical lines', () => {
  const response = makePageOneResponse()

  const lines = parsePageOne(response)

  expect(
    lines.map(({ number, tokens }) => [
      number,
      ...tokens.map(({ ref }) => ref),
    ]),
  ).toEqual([
    [2, '1:1:1', '1:1:2', '1:1:3', '1:1:4', null],
    [3, '1:2:1', '1:2:2', '1:2:3', '1:2:4', null],
    [4, '1:3:1', '1:3:2', null, '1:4:1', '1:4:2', '1:4:3', null],
    [5, '1:5:1', '1:5:2', '1:5:3', '1:5:4', null, '1:6:1'],
    [6, '1:6:2', '1:6:3', null, '1:7:1', '1:7:2', '1:7:3'],
    [7, '1:7:4', '1:7:5', '1:7:6', '1:7:7'],
    [8, '1:7:8', '1:7:9', null],
  ])
  expect(lines[0]?.tokens[0]).toMatchObject({
    glyph: response.verses[0]?.words[0]?.code_v2,
    text: response.verses[0]?.words[0]?.text_qpc_hafs,
  })
})

it('rejects a glyph assigned to the wrong word on page 1', () => {
  const response = makePageOneResponse()
  const firstVerse = response.verses[0]
  if (!firstVerse) throw new Error('The fixture requires a first verse')

  const [first, second] = firstVerse.words
  if (!first || !second) throw new Error('The fixture requires two words')
  const invalid = {
    ...response,
    verses: [
      {
        ...firstVerse,
        words: [
          { ...first, code_v2: second.code_v2 },
          ...firstVerse.words.slice(1),
        ],
      },
      ...response.verses.slice(1),
    ],
  }

  expect(() => parsePageOne(invalid)).toThrow(/Unexpected word or verse end/)
})

it('rejects a misplaced word even when the page still has all seven text lines', () => {
  const response = makePageOneResponse()
  const spanningVerse = response.verses[5]
  const first = spanningVerse?.words[0]
  if (!spanningVerse || !first)
    throw new Error('The fixture requires a verse spanning two lines')
  const invalid = {
    ...response,
    verses: [
      ...response.verses.slice(0, 5),
      {
        ...spanningVerse,
        words: [{ ...first, line_number: 6 }, ...spanningVerse.words.slice(1)],
      },
      ...response.verses.slice(6),
    ],
  }

  expect(() => parsePageOne(invalid)).toThrow(/Unexpected line layout/)
})
