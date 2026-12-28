import { expect, it } from 'vitest'
import { getReadingBlocks } from '../src/features/mushaf/reading-blocks'
import { getPinchZoom } from '../src/features/mushaf/zoom'

it('scales from the starting zoom by the change in finger distance, within 75–200%', () => {
  const start = [
    { clientX: 10, clientY: 10 },
    { clientX: 40, clientY: 50 },
  ]
  const move = (distance: number) => [
    { clientX: 30, clientY: 10 },
    { clientX: 30, clientY: 10 + distance },
  ]

  expect(getPinchZoom(120, start, move(75))).toBe(180)
  expect(getPinchZoom(120, start, move(100))).toBe(200)
  expect(getPinchZoom(120, start, move(25))).toBe(75)
  expect(getPinchZoom(120, start, start.slice(1))).toBe(120)
  expect(getPinchZoom(120, move(0), start)).toBe(120)
})

it('joins lines while keeping word references, headings, basmalas and numbered endings in order', () => {
  const blocks = getReadingBlocks([
    {
      number: 1,
      type: 'ayah',
      centered: false,
      tokens: [{ ref: '112:4:3', glyph: 'x', text: 'لَّهُۥ' }],
    },
    {
      number: 2,
      type: 'ayah',
      centered: false,
      tokens: [
        { ref: '112:4:4', glyph: 'y', text: 'كُفُوًا' },
        { ref: '112:4:5', glyph: 'z', text: 'أَحَدُۢ' },
        { ref: null, glyph: 'a', text: '٤' },
      ],
    },
    { number: 3, type: 'surah_name', centered: true, text: 'سُورَةُ الفَلَق' },
    { number: 4, type: 'basmallah', centered: true },
    {
      number: 5,
      type: 'ayah',
      centered: false,
      tokens: [
        { ref: '113:1:4', glyph: 'b', text: 'ٱلۡفَلَقِ' },
        { ref: null, glyph: 'c', text: '1' },
      ],
    },
  ])

  expect(blocks.map(({ type, text }) => ({ type, text }))).toEqual([
    { type: 'ayah', text: 'لَّهُۥ كُفُوًا أَحَدُۢ ۝٤' },
    { type: 'surah_name', text: 'سُورَةُ الفَلَق' },
    { type: 'basmallah', text: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ' },
    { type: 'ayah', text: 'ٱلۡفَلَقِ ۝١' },
  ])
  expect(blocks.flatMap((block) => block.tokens.map(({ ref }) => ref))).toEqual(
    ['112:4:3', '112:4:4', '112:4:5', null, '113:1:4', null],
  )
})
