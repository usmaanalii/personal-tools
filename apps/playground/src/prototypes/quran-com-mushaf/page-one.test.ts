import { expect, it } from 'vitest'
import { makePageOneResponse } from './page-one.test-data'
import { parsePageOne } from './page-one'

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

  expect(() => parsePageOne(invalid)).toThrow()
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

  expect(() => parsePageOne(invalid)).toThrow()
})
