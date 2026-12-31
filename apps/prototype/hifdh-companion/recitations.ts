import { z } from 'zod'
import {
  editionSchema,
  wordReferenceSchema,
  type WordReference,
  type MushafSource,
} from '../src/features/mushaf/mushaf-source'
import { buildPlan, type Plan } from '../src/features/recitation/recall'
import { getAayahs } from '../src/features/recitation/reference'

const chapter = z.int().min(1).max(114)
const duration = z.int().nonnegative()
const read = z.object({
  surah: chapter,
  from: z.int().positive(),
  to: z.int().positive(),
  // Older sessions record only the aayah range.
  lastWord: z.int().positive().optional(),
  complete: z.boolean(),
  scoring: z.literal('retained-marks').optional(),
  active_ms: duration,
  pages: z.array(z.int().min(1).max(604)).nonempty(),
})
export const recitation = z
  .object({
    id: z.uuid(),
    edition: editionSchema,
    started_at: z.iso.datetime({ offset: true }),
    ended_at: z.iso.datetime({ offset: true }),
    deleted_at: z.iso.datetime({ offset: true }).nullish(),
    active_ms: duration,
    reads: read.array(),
    hints: wordReferenceSchema.array(),
    mistakes: wordReferenceSchema.array(),
  })
  .transform((session) => {
    // Older reads required a second confirmation for every retained hint.
    // Record the scoring rule in the existing reads JSON so that exclusions
    // (including removing the last mistake) survive reopening the session.
    const legacy = new Set(
      session.reads.filter((r) => !r.scoring).map((r) => r.surah),
    )
    const hints = [...new Set(session.hints)]
    const counted = new Set(session.mistakes)
    return {
      ...session,
      reads: session.reads.map((r) => ({
        ...r,
        scoring: 'retained-marks' as const,
      })),
      hints,
      mistakes: hints.filter(
        (ref) => counted.has(ref) || legacy.has(Number(ref.split(':')[0])),
      ),
    }
  })
export const rule = z.object({
  surah: z.int().min(0).max(114),
  threshold: z.int().min(0).max(999).nullable(),
})
export type Recitation = z.infer<typeof recitation>
export type Read = Recitation['reads'][number]
export type Rule = z.infer<typeof rule>

export function threshold(rules: Rule[], surah: number) {
  return (
    rules.find((r) => r.surah === surah)?.threshold ??
    rules.find((r) => !r.surah)?.threshold ??
    3
  )
}

export function startClock(now: number) {
  return { start: now, since: now as number | null, elapsed: 0 }
}
export type Clock = ReturnType<typeof startClock>

export function elapsed(clock: Clock, now: number) {
  return (
    clock.elapsed + (clock.since === null ? 0 : Math.max(0, now - clock.since))
  )
}

export function switchClock(
  clock: Clock,
  running: boolean,
  now: number,
): Clock {
  return { ...clock, elapsed: elapsed(clock, now), since: running ? now : null }
}

export function timeOfDay(value: string | number) {
  return new Date(value).toLocaleTimeString('en-US')
}

export function shortDate(value: string) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  })
}

export function displayTime(ms: number, timer = false) {
  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const part = String(seconds % 60).padStart(2, '0')
  if (timer) return `${String(minutes).padStart(2, '0')}:${part}`
  return minutes ? `${minutes}m ${part}s` : `${seconds}s`
}

// Record the active-time boundary when the last word of each surah is heard.
// Hints reveal words too, so the visible prefix alone cannot prove completion.
export type Boundaries = Readonly<
  Record<number, { at: number; complete: boolean }>
>

export function finishRead(
  plan: Plan,
  edition: MushafSource['edition'],
  through: number,
  hints: readonly WordReference[],
  boundaries: Boundaries,
  clock: Clock,
  now: number,
  mistakes: readonly WordReference[] = [],
): Recitation {
  const active = elapsed(clock, now)
  const reads: Read[] = []
  let previousEnd = 0
  for (const ref of plan.words.slice(0, through + 1)) {
    const [s, a] = ref.split(':')
    const surah = Number(s)
    const page = plan.pageOf(ref)
    let current = reads.at(-1)
    if (!current || current.surah !== surah) {
      if (current) {
        const boundary = boundaries[current.surah]?.at ?? previousEnd
        current.active_ms = boundary - previousEnd
        previousEnd = boundary
      }
      current = {
        surah,
        from: Number(a),
        to: Number(a),
        complete: false,
        scoring: 'retained-marks',
        active_ms: active - previousEnd,
        pages: [],
      }
      reads.push(current)
    }
    current.to = Number(a)
    if (current.pages.at(-1) !== page) current.pages.push(page)
    current.complete = current.from === 1 && !!boundaries[surah]?.complete
  }
  const last = reads.at(-1)
  const finalWord = plan.words[through]
  if (
    last &&
    finalWord &&
    plan.words[through + 1]?.startsWith(`${last.surah}:${last.to}:`)
  ) {
    last.lastWord = Number(finalWord.split(':')[2])
  }

  // Hints and manual marks can overlap when a phrase is repeated.
  const marks = [...new Set([...hints, ...mistakes])]
  return {
    id: crypto.randomUUID(),
    edition,
    started_at: new Date(clock.start).toISOString(),
    ended_at: new Date(now).toISOString(),
    active_ms: active,
    reads,
    hints: marks,
    mistakes: [...marks],
  }
}

export function fullReads(history: Recitation[], surah: number) {
  return history.filter(
    (session) =>
      !session.deleted_at &&
      session.reads.some((read) => read.surah === surah && read.complete),
  )
}

function reaches(read: Read, aayah: number, word = Infinity) {
  return (
    read.to > aayah ||
    (read.to === aayah && (read.lastWord ?? Infinity) >= word)
  )
}

export function coversRead(previous: Read, current: Read) {
  return (
    previous.surah === current.surah &&
    previous.from <= current.from &&
    reaches(previous, current.to, current.lastWord)
  )
}

export function pageCounts(
  session: Recitation,
  read: Read,
  pageOf: Plan['pageOf'],
) {
  const mistakes = session.mistakes.filter((ref) => {
    const [surah, aayah, word] = ref.split(':')
    return (
      Number(surah) === read.surah &&
      Number(aayah) >= read.from &&
      reaches(read, Number(aayah), Number(word))
    )
  })
  return read.pages.map((page) => ({
    page,
    count: mistakes.filter((ref) => pageOf(ref) === page).length,
  }))
}

export function practicePages(
  history: Recitation[],
  surah: number,
  limit: number,
  pageOf: Plan['pageOf'],
) {
  const pages = new Map<number, { date: string; count: number }[]>()
  for (const session of fullReads(history, surah).slice(0, 4)) {
    const read = session.reads.find((read) => read.surah === surah)
    if (!read) continue
    for (const { page, count } of pageCounts(session, read, pageOf)) {
      const counts = pages.get(page) ?? []
      counts.push({ date: session.ended_at, count })
      pages.set(page, counts)
    }
  }
  return Array.from(pages, ([page, counts]) => ({
    page,
    counts,
    flags: counts.filter((c) => c.count > limit).length,
  }))
    .filter((row) => row.flags >= 2)
    .sort((a, b) => b.flags - a.flags || a.page - b.page)
}

export function pagePlan(
  surah: number,
  page: number,
  edition: MushafSource['edition'],
) {
  const all = buildPlan(
    { surah, fromAyah: 1, toAyah: getAayahs(surah).length },
    edition,
  )
  const verses = all.verses.filter(
    (v) => all.pageOf(`${surah}:${v.ayah}:1`) === page,
  )
  const from = verses[0],
    to = verses.at(-1)
  if (!from || !to) return
  return buildPlan({ surah, fromAyah: from.ayah, toAyah: to.ayah }, edition)
}
