import { expect, it } from 'vitest'
import {
  buildProviderVerseResponse,
  buildProviderWord,
  mockProviderAndRequestVerses,
} from './test-utils/verse-word-requests'

it('publishes validated words with occurrence identity and excludes verse-end markers', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
  )
  expect(response.status).toBe(200)
  const body = await response.json()
  expect(body).toMatchObject({
    verses: [
      {
        number: 1,
        words: [
          {
            chapter: 1,
            verse: 1,
            position: 1,
            arabic: 'بِسْمِ',
            meaning: 'In (the) name',
            transliteration: "bis'mi",
          },
        ],
      },
    ],
  })
  expect(body.verses[0].words).toHaveLength(1)
})

it.each([
  { reason: 'word data is null', words: null },
  { reason: 'the word list is empty', words: [] },
  {
    reason: 'a word position is zero',
    words: [{ ...buildProviderWord(), position: 0 }],
  },
  {
    reason: 'word positions are duplicated',
    words: [buildProviderWord(), buildProviderWord()],
  },
  {
    reason: 'word positions do not start at one',
    words: [buildProviderWord({ position: 2 })],
  },
  {
    reason: 'the Arabic word is empty',
    words: [{ ...buildProviderWord(), text_uthmani: '' }],
  },
  {
    reason: 'the word has an unknown character type',
    words: [{ ...buildProviderWord(), char_type_name: 'unknown' }],
  },
])(
  'returns the verse without selectable words when $reason',
  async ({ words }) => {
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(words),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      verses: [{ number: 1, arabic: 'بِسْمِ', translationHtml: 'In the name' }],
      translationName: 'M.A.S. Abdel Haleem',
      nextPage: null,
    })
  },
)

it('retains a word with a non-English gloss and returns null for meaning and transliteration', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse([
      {
        ...buildProviderWord(),
        translation: { text: 'اسم', language_name: 'arabic' },
        transliteration: null,
      },
    ]),
  )
  expect(await response.json()).toMatchObject({
    verses: [{ words: [{ meaning: null, transliteration: null }] }],
  })
})

it('preserves the legacy provider response including its original word fields', async () => {
  const payload = buildProviderVerseResponse()
  expect(
    await (
      await mockProviderAndRequestVerses(payload, { legacy: true })
    ).json(),
  ).toEqual(payload)
})

it('keeps repeated words as distinct occurrences ordered by provider position', async () => {
  const body = await (
    await mockProviderAndRequestVerses(
      buildProviderVerseResponse([
        buildProviderWord({ position: 2 }),
        buildProviderWord({ position: 1 }),
      ]),
    )
  ).json()
  expect(
    body.verses[0].words.map((item: { position: number }) => item.position),
  ).toEqual([1, 2])
})
