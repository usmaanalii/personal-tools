import { z } from 'zod'
import type { PrivateLibrary } from './private-library'
import {
  wordReferenceSchema,
  type WordReference,
} from '../mushaf/mushaf-source'

const key = z.string().regex(/^\d+:\d+$/)
const words = z.record(z.string(), z.string())
const passage = z.object({
  roots: words,
  lemmas: words.nullable(),
  juz: z.number().int().min(1).max(30),
  translation: z.string(),
  commentary: z.string(),
  commentaryKey: key,
  topics: z.array(z.string()),
  similar: z.array(z.object({ matched_ayah_key: key, score: z.number() })),
  audio: z.object({
    audio_url: z
      .string()
      .regex(/^https:\/\/audio-cdn\.tarteel\.ai\/quran\/husary\/\d{6}\.mp3$/),
    segments: z.array(z.tuple([z.number(), z.number(), z.number()])),
  }),
  sync: z.boolean(),
})

export function getAayah(ref: WordReference) {
  return ref.slice(0, ref.lastIndexOf(':'))
}

export async function loadQulPassage(
  ref: WordReference,
  signal: AbortSignal,
  files?: PrivateLibrary,
) {
  if (!import.meta.env.DEV && !files) return null

  const chapter = ref.split(':')[0]
  const url = new URL(
    `${import.meta.env.BASE_URL}data/qul/downloads/explorer/${chapter}.json`,
    location.origin,
  )
  const response = files
    ? await files(`explorer/${chapter}.json`, signal)
    : await fetch(url, {
        signal,
        headers: { Accept: 'application/json' },
      })

  if (response.status === 404) return null

  if (!response.ok) throw new Error('Cannot read the QUL export')

  const records = z.record(z.string(), z.unknown()).parse(await response.json())
  const data = passage.parse(records[getAayah(ref)])

  return { ...data, root: data.roots[ref], lemma: data.lemmas?.[ref] }
}

export type QulPassage = NonNullable<Awaited<ReturnType<typeof loadQulPassage>>>

export function getPlayingWord(
  data: QulPassage,
  aayah: string,
  seconds: number,
) {
  if (!data.sync) return undefined

  const time = seconds * 1000
  const segment = data.audio.segments.find(
    ([, start, end]) => time >= start && time < end,
  )

  if (!segment) return undefined

  return wordReferenceSchema.parse(`${aayah}:${segment[0]}`)
}
