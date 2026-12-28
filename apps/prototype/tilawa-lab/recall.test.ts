import { expect, it } from 'vitest'
import {
  buildPlan,
  getProgress,
  initialProgress,
} from '../src/features/recitation/recall'

it('reveals the selected passage through the locked word and holds that place across repeats and loss of tracking', () => {
  const plan = buildPlan({ surah: 112, fromAyah: 2, toAyah: 3 }, 'qul-1405h')
  const word = { surah: 112, ayah: 3, word: 2 }

  const heard = getProgress(plan, initialProgress, word)
  const repeated = getProgress(plan, heard, { ...word, word: 1 })
  const lost = getProgress(plan, repeated, undefined)
  const outside = getProgress(plan, lost, { ...word, ayah: 4 })

  expect(plan.words.slice(0, heard.through + 1)).toEqual([
    '112:2:1',
    '112:2:2',
    '112:3:1',
    '112:3:2',
  ])
  expect(repeated.through).toBe(heard.through)
  expect(lost.through).toBe(heard.through)
  expect(outside.through).toBe(heard.through)
  expect(lost.current).toBeUndefined()
})

it('reveals one hint at a time and waits for both parts of the joined word at 37:130', () => {
  const plan = buildPlan({ surah: 37, fromAyah: 130, toAyah: 130 }, 'qul-1405h')
  const heard = getProgress(plan, initialProgress, {
    surah: 37,
    ayah: 130,
    word: 3,
  })

  const hint = getProgress(plan, heard, 'hint')
  const complete = getProgress(plan, hint, { surah: 37, ayah: 130, word: 4 })

  expect(heard.through).toBe(1)
  expect(hint.hint).toBe('37:130:3')
  expect(hint.through).toBe(2)
  expect(complete.current).toBe('37:130:3')
  expect(complete.hint).toBeUndefined()
  expect(getProgress(plan, complete, 'hint')).toEqual(complete)
})

it('includes all three surahs on page 604 and turns the page at 5:83 in a longer passage', () => {
  const page = buildPlan(604, 'qul-1405h')
  const passage = buildPlan({ surah: 5, fromAyah: 82, toAyah: 83 }, 'qul-1405h')

  expect(page.words[0]).toBe('112:1:1')
  expect(page.words.at(-1)).toBe('114:6:3')
  expect(page.passage).toBeNull()
  expect(passage.pageOf('5:82:1')).toBe(121)
  expect(passage.pageOf('5:83:1')).toBe(122)
})

it('continues a page selection onto the following page and stops at its last aayah', () => {
  const plan = buildPlan(121, 'qul-1405h', 122)
  const first = { surah: 5, ayah: 83, word: 1 }

  const next = getProgress(plan, initialProgress, first)

  expect(next.current).toBe('5:83:1')
  expect(next.current && plan.pageOf(next.current)).toBe(122)
  expect(plan.words[0]).toBe('5:77:1')
  expect(plan.verses.at(-1)).toEqual({ surah: 5, ayah: 89 })
})
