import * as z from 'zod'
import {
  AudioSchema,
  type AudioQuery,
} from '../../../packages/api-contracts/src/quran-explorer.ts'

const integer = z
  .union([z.number(), z.string().regex(/^\d+$/)])
  .pipe(z.coerce.number<string | number>().int().nonnegative())
const segment = z.tuple([integer, integer, integer, integer])
const recording = z.object({
  verse_key: z.string(),
  url: z.string(),
  segments: z.array(z.unknown()).nullish(),
})

const chapterFile = z.object({
  audio_file: z.object({
    chapter_id: z.number(),
    audio_url: z.string(),
    timestamps: z.array(z.unknown()).nullish(),
  }),
})
const timing = z.object({
  verse_key: z.string(),
  timestamp_from: integer,
  timestamp_to: integer,
  segments: z.array(z.unknown()).nullish(),
})
const chapterSegment = z.tuple([integer, integer, integer])

const wordFile = z.object({
  verse: z.object({ verse_key: z.string(), words: z.array(z.unknown()) }),
})
const word = z.object({
  position: z.number(),
  char_type_name: z.literal('word'),
  audio_url: z.string(),
  text_uthmani: z.string(),
})

export async function readExplorerAudio(
  query: AudioQuery,
  environment: string,
  read: (path: string) => Promise<unknown>,
) {
  const { ayah, id } = query

  if (query.mode === 'word') {
    const path = `verses/by_key/${ayah}?words=true&word_fields=audio_url,text_uthmani`
    const { verse } = wordFile.parse(await read(path))
    const matches = verse.words.flatMap((value) => {
      const row = word.safeParse(value)

      return row.success && row.data.position === Number(id) ? [row.data] : []
    })
    const selected = matches[0]
    const file = [...ayah.split(':'), id]
      .map((n) => n.padStart(3, '0'))
      .join('_')

    if (
      verse.verse_key !== ayah ||
      matches.length !== 1 ||
      selected?.audio_url !== `wbw/${file}.mp3`
    )
      throw new Error('Unexpected word recording')

    return AudioSchema.parse({
      ...query,
      environment,
      path,
      url: `https://audio.qurancdn.com/${selected.audio_url}`,
      text: selected.text_uthmani,
      segments: [],
    })
  }

  if (query.mode === 'chapter') {
    const chapter = Number(ayah.split(':')[0])
    const path = `chapter_recitations/${id}/${chapter}?segments=true`
    const { audio_file: file } = chapterFile.parse(await read(path))

    if (file.chapter_id !== chapter)
      throw new Error('Unexpected chapter recording')

    const matches = file.timestamps?.flatMap((value) => {
      const row = timing.safeParse(value)

      return row.success &&
        row.data.verse_key === ayah &&
        row.data.timestamp_to > row.data.timestamp_from
        ? [row.data]
        : []
    })
    const stamp = matches?.length === 1 ? matches[0] : undefined
    const segments = (stamp?.segments ?? []).flatMap((value) => {
      const parsed = chapterSegment.safeParse(value)

      if (!parsed.success) return []

      const [position, start, end] = parsed.data

      return position > 0 && end > start ? [{ position, start, end }] : []
    })

    return AudioSchema.parse({
      ...query,
      environment,
      path,
      url: file.audio_url,
      start: stamp?.timestamp_from,
      end: stamp?.timestamp_to,
      segments,
    })
  }

  const path = `recitations/${id}/by_ayah/${ayah}?fields=segments,verse_key,url`
  const { audio_files } = z
    .object({ audio_files: z.array(recording).length(1) })
    .parse(await read(path))
  const row = audio_files[0]

  if (!row || row.verse_key !== ayah)
    throw new Error('Unexpected aayah recording')

  const url = new URL(row.url, 'https://audio.qurancdn.com/').href
  const file = ayah
    .split(':')
    .map((n) => n.padStart(3, '0'))
    .join('')

  if (!url.endsWith(`/${file}.mp3`)) throw new Error('Mismatched recitation')

  const segments = (row.segments ?? []).flatMap((value) => {
    const parsed = segment.safeParse(value)

    if (!parsed.success) return []

    const [offset, last, start, end] = parsed.data
    const position = offset + 1
    const through = last > position ? last : undefined

    return last >= position && end > start
      ? [{ position, through, start, end }]
      : []
  })

  return AudioSchema.parse({ ...query, environment, path, url, segments })
}
