type Aayah = { surah: number; aayah: number; text: string }
export type HeardWord = { word: string; start: number; end: number }
export type Passage = {
  surah: number
  first: number
  last: number
  start: number
  end: number
  uncertainStart: boolean
  uncertainEnd: boolean
}

export function windows(seconds: number) {
  const ranges: [number, number][] = []
  for (let start = 0; start < seconds; start += 20) {
    const end = Math.min(start + 24, seconds)
    ranges.push([start, end])
    if (end === seconds) break
  }
  return ranges
}

function normalise(word: string) {
  return word
    .normalize('NFKC')
    .replace(/[\p{M}ـۖ-ۭ]/gu, '')
    .replace(/[أإآٱ]/gu, 'ا')
    .replace(/ى/gu, 'ي')
}

export function createMatcher(verses: readonly Aayah[]) {
  const words = verses.flatMap(({ surah, aayah, text }) =>
    text
      .split(/\s+/u)
      .map(normalise)
      .filter(Boolean)
      .map((word) => ({ surah, aayah, word })),
  )
  const positions = new Map<string, number[]>()
  words.forEach(({ word }, i) => {
    const list = positions.get(word)
    if (list) list.push(i)
    else positions.set(word, [i])
  })
  const passages: Passage[] = []
  let previousEnd = -1

  function add(offset: number, heard: readonly HeardWord[]) {
    // Keep context across the seam, but require progress past the shared four seconds.
    const audio = heard
      .map((item) => ({ ...item, word: normalise(item.word) }))
      .filter((item) => item.word)
    for (let i = 0; i < audio.length; ) {
      const start = audio[i]
      if (!start) break
      let candidates = positions.get(start.word) ?? []
      const distinct = new Set([start.word])
      let length = 1
      while (i + length < audio.length) {
        const next = audio[i + length]
        if (!next) break
        const extended = candidates.filter(
          (p) =>
            words[p + length]?.word === next.word &&
            words[p + length]?.surah === words[p]?.surah,
        )
        if (!extended.length) break
        candidates = extended
        distinct.add(next.word)
        length++
      }
      const position = candidates[0]
      if (
        candidates.length !== 1 ||
        position === undefined ||
        distinct.size < 3
      ) {
        i++
        continue
      }
      const end = position + length - 1
      const first = words[position]
      const last = words[end]
      const finish = audio[i + length - 1]
      i += length
      if (
        !first ||
        !last ||
        !finish ||
        first.surah === 1 ||
        (offset > 0 && finish.start < 4)
      )
        continue
      const before = words[position - 1]
      const after = words[end + 1]
      const passage = {
        surah: first.surah,
        first: first.aayah,
        last: last.aayah,
        start: offset + start.start,
        end: offset + finish.end,
        uncertainStart:
          before?.surah === first.surah && before.aayah === first.aayah,
        uncertainEnd: after?.surah === last.surah && after.aayah === last.aayah,
      }
      const previous = passages.at(-1)
      const overlap = offset > 0 && start.start < 4
      if (
        previous &&
        previous.surah === passage.surah &&
        overlap &&
        end <= previousEnd
      )
        continue
      if (
        previous &&
        previous.surah === passage.surah &&
        (position > previousEnd || overlap) &&
        passage.first <= previous.last + 1
      ) {
        previous.last = passage.last
        previous.end = passage.end
        previous.uncertainEnd = passage.uncertainEnd
      } else passages.push(passage)
      previousEnd = end
    }
  }
  return { add, results: () => passages }
}
