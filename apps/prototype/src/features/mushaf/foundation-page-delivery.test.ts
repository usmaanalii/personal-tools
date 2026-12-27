import { readFileSync } from 'node:fs'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '../../test-server'
import { fontIntegrity, mockPageFontAndGetRegistry } from './mushaf.test-data'
import { createQuranFoundationSource } from './quran-foundation-source'
import { createFoundationStorySource } from './quran-foundation-story-fixture'
import {
  makePageOneResponse,
  makeRetainedPageOne,
} from './quran-foundation.test-data'

function loadHostedWords(page: ReturnType<typeof makeRetainedPageOne>) {
  const url = 'https://example.test/quran/pages/1'
  server.use(
    http.get(url, () =>
      HttpResponse.json({
        ...page,
        number: 1,
        fontSha256: fontIntegrity.slice('sha256-'.length),
      }),
    ),
  )

  return createQuranFoundationSource(url).loadWords(1, {
    signal: new AbortController().signal,
  })
}

function loadBundledPage(page: ReturnType<typeof makePageOneResponse>) {
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })

  server.use(
    http.get('*/mushaf-reader/page-1.json', () => HttpResponse.json(page)),
    http.get('*/mushaf-reader/page-1.woff2', () =>
      HttpResponse.arrayBuffer(
        new Uint8Array(readFileSync('public/qul/p1.woff2')).buffer,
      ),
    ),
  )

  return createQuranFoundationSource('').load(
    1,
    new AbortController().signal,
    false,
  )
}

it('centres only the four short aayah lines on Foundation page 604', async () => {
  const directory = 'https://example.test/qul/'
  const source = createFoundationStorySource(directory)

  server.use(
    http.get(`${directory}p604.json`, () =>
      HttpResponse.text(readFileSync('public/qul/p604.json', 'utf8')),
    ),
  )

  const lines = await source.loadLines(604, new AbortController().signal)
  const centred = lines.filter((line) => line.type === 'ayah' && line.centered)

  expect(centred.map((line) => line.number)).toEqual([4, 9, 14, 15])
})

it('rejects hosted words with digits in place of Arabic text', async () => {
  const invalid = makeRetainedPageOne('123')

  await expect(loadHostedWords(invalid)).rejects.toThrow(
    /Missing readable Arabic/,
  )
})

it('rejects a hosted word whose reference points to the next word', async () => {
  const { lines } = makeRetainedPageOne('كلمة')
  const [firstLine, ...rest] = lines
  const [first, ...remaining] = firstLine?.tokens ?? []

  if (!firstLine || !first?.reference)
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

  await expect(loadHostedWords(invalid)).rejects.toThrow(
    /Unexpected word reference/,
  )
})

it('rejects a hosted page missing its last line', async () => {
  const { lines } = makeRetainedPageOne('كلمة')
  const incomplete = { lines: lines.slice(0, -1) }

  await expect(loadHostedWords(incomplete)).rejects.toThrow(
    /Unexpected line layout/,
  )
})

it('rejects a hosted page with the second glyph in the first position', async () => {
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

  await expect(loadHostedWords(invalid)).rejects.toThrow(/Unexpected glyph/)
})

it('returns the opening page’s words and verse endings in their printed lines', async () => {
  const response = makePageOneResponse()

  const page = await loadBundledPage(response)
  const lines = page.lines.filter((line) => line.type === 'ayah')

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

it('rejects a bundled page with the second glyph in the first position', async () => {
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

  await expect(loadBundledPage(invalid)).rejects.toThrow(
    /Unexpected word or verse end/,
  )
})

it('rejects a bundled page with the first word of verse six on the wrong line', async () => {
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

  await expect(loadBundledPage(invalid)).rejects.toThrow(
    /Unexpected line layout/,
  )
})
