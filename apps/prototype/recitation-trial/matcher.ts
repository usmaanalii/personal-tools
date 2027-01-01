import { getSustainedEnd, sampleRate } from './acoustic'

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

const windowSeconds = 24

export function windows(seconds: number) {
  const ranges: [number, number][] = []
  for (let start = 0; start < seconds; start += 20) {
    const end = Math.min(start + windowSeconds, seconds)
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

function matchesWord(heard: string, word: string) {
  if (heard === word) return true
  if (Math.min(heard.length, word.length) < 4) return false
  if (Math.abs(heard.length - word.length) > 1) return false

  let i = 0

  while (i < heard.length && heard[i] === word[i]) i++

  return (
    heard.slice(i + Number(heard.length >= word.length)) ===
    word.slice(i + Number(word.length >= heard.length))
  )
}

export function createMatcher(verses: readonly Aayah[]) {
  const words = verses.flatMap(({ surah, aayah, text }) =>
    text
      .split(/\s+/u)
      .map(normalise)
      .filter(Boolean)
      .map((word, index) => ({ surah, aayah, word, index })),
  )
  const positions = new Map<string, number[]>()
  const surahEnds = new Map<number, number>()
  words.forEach(({ word, surah }, i) => {
    surahEnds.set(surah, i)
    const list = positions.get(word)
    if (list) list.push(i)
    else positions.set(word, [i])
  })
  const passages: Passage[] = []
  const finalWordStarts = new WeakMap<Passage, number>()
  let fatihahAayahs: ReadonlySet<number> = new Set()
  let unmatched: readonly HeardWord[] = []
  let previousEnd = -1

  function getOpeningPair(position: number, time: number) {
    const [left, right] = unmatched
    const anchor = words[position]
    const before = words[position - 1]

    if (!left || !right || !anchor || !before || anchor.index !== 0) return
    if (before.surah !== anchor.surah || before.aayah !== anchor.aayah - 1)
      return
    if (before.index < 2 || before.index > 3) return
    if (
      left.word === right.word ||
      Math.max(left.word.length, right.word.length) < 4
    )
      return
    if (left.start <= (passages.at(-1)?.end ?? -1)) return
    if (left.end > right.start || right.end > time) return
    if (time - left.start > windowSeconds / 2) return

    const start = position - before.index - 1

    if (
      left.word !== words[start]?.word ||
      right.word !== words[start + 1]?.word
    )
      return

    return { first: before.aayah, start: left.start, uncertainStart: true }
  }

  function getContinuation(
    time: number,
    first: string,
    second: string | undefined,
  ) {
    const previous = passages.at(-1)

    if (!previous || !second || first === second || fatihahAayahs.size > 1)
      return
    if (time - previous.end > windowSeconds) return
    if (Math.max(first.length, second.length) < 4) return

    let match: number | undefined

    for (let p = previousEnd + 1; p < words.length; p++) {
      const left = words[p]
      const right = words[p + 1]

      if (!left || !right || right.surah !== previous.surah) break
      if (right.aayah > previous.last + 1) break
      if (left.word === right.word) continue

      const clipped =
        Math.min(first.length, second.length) >= 3 &&
        first.length + second.length >= 8 &&
        left.word.slice(0, -1) === first &&
        right.word.slice(0, -1) === second

      if (
        !clipped &&
        !(matchesWord(first, left.word) && matchesWord(second, right.word))
      )
        continue

      if (match !== undefined) return

      match = p
    }

    return match
  }

  function getExactRun(audio: readonly HeardWord[], i: number) {
    const start = audio[i]

    if (!start) return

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

    if (distinct.size < 3) return

    return {
      position:
        candidates.length === 1
          ? candidates[0]
          : candidates.find((p) => words[p]?.surah === 1),
      length,
    }
  }

  function getMatch(audio: readonly HeardWord[], i: number, time: number) {
    const exact = getExactRun(audio, i)

    if (exact) return exact

    const first = audio[i]

    if (!first) return

    const position = getContinuation(time, first.word, audio[i + 1]?.word)

    if (position === undefined || getExactRun(audio, i + 1)) return

    return { position, length: 2 }
  }

  function getEndCue(
    audio: readonly HeardWord[],
    i: number,
    finish: HeardWord,
    end: number,
  ) {
    const last = words[end]
    const remaining = words[end + 1]
    const following = words[end + 2]
    const fragment = audio[i]
    const word = audio[i + 1]
    const next = audio[i + 2]

    if (!last || !remaining || !fragment || !word || !next) return finish.end
    if (last.surah !== remaining.surah || last.aayah !== remaining.aayah)
      return finish.end
    if (following?.surah === last.surah && following.aayah === last.aayah)
      return finish.end

    if (fragment.word !== remaining.word[0] || word.word[0] !== fragment.word)
      return finish.end
    if (
      !Array.from(word.word.slice(1)).some((letter) =>
        remaining.word.slice(1).includes(letter),
      )
    )
      return finish.end
    if (fragment.start - finish.end > 0.5 || word.start - fragment.end > 0.5)
      return finish.end
    if (getExactRun(audio, i) || getExactRun(audio, i + 1)) return finish.end

    const pause = next.start - word.end

    if (pause < 1) return finish.end

    const cue = word.end + Math.min(pause / 2, 1)

    return cue - finish.end <= 4 ? cue : finish.end
  }

  function add(offset: number, heard: readonly HeardWord[]) {
    // Keep context across the seam, but require progress past the shared four seconds.
    const audio = heard
      .map((item) => ({ ...item, word: normalise(item.word) }))
      .filter((item) => item.word)

    for (let i = 0; i < audio.length; ) {
      const start = audio[i]

      if (!start) break

      const match = getMatch(audio, i, offset + start.start)

      if (match?.position === undefined) {
        unmatched = [
          ...unmatched.slice(-1),
          {
            word: start.word,
            start: offset + start.start,
            end: offset + start.end,
          },
        ]
        i++
        continue
      }

      const { position, length } = match
      const end = position + length - 1
      const first = words[position]
      const last = words[end]
      const finish = audio[i + length - 1]
      const opening =
        length >= 3 ? getOpeningPair(position, offset + start.start) : undefined

      unmatched = []
      i += length

      if (!first || !last || !finish || (offset > 0 && finish.start < 4))
        continue

      if (first.surah === 1) {
        fatihahAayahs = new Set([...fatihahAayahs, first.aayah, last.aayah])
        continue
      }

      const previous = fatihahAayahs.size > 1 ? undefined : passages.at(-1)

      fatihahAayahs = new Set()

      const after = words[end + 1]
      const passage = {
        surah: first.surah,
        first: first.aayah,
        last: last.aayah,
        start: offset + start.start,
        end: offset + getEndCue(audio, i, finish, end),
        uncertainStart: first.index > 0,
        ...opening,
        uncertainEnd:
          start.word !== first.word ||
          finish.word !== last.word ||
          (after?.surah === last.surah && after.aayah === last.aayah),
      }
      const overlap = offset > 0 && start.start < 4
      const next = words[previousEnd + 1]
      const nearby = previous && passage.start - previous.end <= windowSeconds
      const bridgesGap =
        nearby && length >= 3 && passage.first <= previous.last + 3
      const resumesPhrase =
        nearby &&
        next?.aayah === previous.last &&
        next.surah === previous.surah &&
        passage.first === previous.last

      if (
        previous &&
        previous.surah === passage.surah &&
        (overlap || resumesPhrase) &&
        end <= previousEnd
      )
        continue

      if (
        previous &&
        previous.surah === passage.surah &&
        (position > previousEnd || overlap || resumesPhrase) &&
        (passage.first <= previous.last + 1 || bridgesGap)
      ) {
        previous.last = passage.last
        previous.end = passage.end
        previous.uncertainEnd = passage.uncertainEnd
        finalWordStarts.set(previous, offset + finish.start)
      } else {
        passages.push(passage)
        finalWordStarts.set(passage, offset + finish.start)
      }

      previousEnd = end
    }
  }

  function getRecoveredEnd(
    passage: Passage,
    start: number,
    heard: readonly HeardWord[],
  ) {
    const audio = heard.map((item) => ({
      ...item,
      word: normalise(item.word),
    }))

    for (const [i, item] of audio.entries()) {
      const run = getExactRun(audio, i)

      if (run?.position === undefined) continue

      const end = run.position + run.length - 1
      const last = words[end]
      const after = words[end + 1]
      const finish = audio[i + run.length - 1]

      if (last?.surah !== passage.surah || last.aayah !== passage.last) continue
      if (after?.surah === last.surah && after.aayah === last.aayah) continue
      if (!finish || start + finish.end <= passage.end) continue
      if (start + item.start > passage.end + 4) continue

      return { ...passage, end: start + finish.end, uncertainEnd: false }
    }

    const last = surahEnds.get(passage.surah)

    if (last === undefined) return passage

    const left = words[last - 1]
    const right = words[last]

    if (!left || !right || right.aayah !== passage.last + 1) return passage
    if (right.index !== 1 || left.word === right.word) return passage

    for (const [i, item] of audio.entries()) {
      const finish = audio[i + 1]
      const next = audio[i + 2]
      const gap = start + item.start - passage.end

      if (!finish || !next || gap < 0 || gap > 4) continue
      if (item.word === finish.word || next.start - finish.end < 1) continue
      if (Math.max(item.word.length, finish.word.length) < 4) continue
      if (!matchesWord(item.word, left.word)) continue
      if (!matchesWord(finish.word, right.word)) continue

      const end =
        start + finish.end + Math.min((next.start - finish.end) / 2, 1)

      return { ...passage, last: right.aayah, end, uncertainEnd: true }
    }

    return passage
  }

  async function refineEnds(
    samples: Float32Array,
    recognise: (start: number, end: number) => Promise<readonly HeardWord[]>,
  ) {
    const duration = samples.length / sampleRate
    const ranges = windows(duration)
    const refined: Passage[] = []

    for (const [i, passage] of passages.entries()) {
      const limit = passages[i + 1]?.start ?? duration
      const edge = ranges.find(([, end]) => end >= passage.end)?.[1]
      const onset = finalWordStarts.get(passage) ?? passage.end

      const pause =
        !passage.uncertainEnd && passage.end - onset >= 3
          ? getSustainedEnd(samples, onset + 1, limit)
          : onset

      if (pause > onset + 1) {
        refined.push({ ...passage, end: pause })
        continue
      }

      if (!edge || edge - passage.end > 4 || edge >= limit) {
        refined.push(passage)
        continue
      }

      const start = edge - windowSeconds / 2
      const stop = Math.min(start + windowSeconds, limit)
      const result = passage.uncertainEnd
        ? getRecoveredEnd(passage, start, await recognise(start, stop))
        : passage
      const boundary = passage.uncertainEnd ? stop : edge
      const end =
        result.end === boundary
          ? getSustainedEnd(samples, boundary, limit)
          : result.end

      refined.push({ ...result, end })
    }

    return refined
  }

  return { add, results: () => passages, refineEnds }
}
