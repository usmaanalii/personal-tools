import { z } from 'zod'
import type { PrivateLibrary } from './private-library'
import resources from './catalogue.json'
import type { WordReference } from '../mushaf/mushaf-source'
import { createQulSource } from '../mushaf/mushaf-pages'
import { getQulPassagePage } from '../mushaf/qul-passage-page'
import { getSource } from './catalogue'
import { getAayah } from './passage'
import type { QulResource } from './catalogue'

async function readLibrary(
  path: string,
  signal: AbortSignal,
  files?: PrivateLibrary,
): Promise<unknown> {
  if (files) return (await files(`library/${path}.json`, signal)).json()

  const url = new URL(
    `${import.meta.env.BASE_URL}data/qul/downloads/library/${path}.json`,
    location.origin,
  )
  const response = await fetch(url, { signal })

  if (!response.ok) throw new Error('QUL download unavailable')

  return response.json()
}

export async function loadLibrary(signal: AbortSignal, files?: PrivateLibrary) {
  const ids = z
    .array(z.number().int())
    .parse(await readLibrary('index', signal, files))

  return resources.filter((item) => ids.includes(item.id))
}

export async function loadPages(
  resource: QulResource,
  signal: AbortSignal,
  files?: PrivateLibrary,
) {
  return z
    .array(z.number().int().positive())
    .min(1)
    .parse(await readLibrary(`${resource.id}/pages`, signal, files))
}

function getTrack(
  records: Record<string, unknown>,
  chapter: string,
  key: string,
) {
  const full = records[chapter] !== undefined
  const track = full ? records[chapter] : records[key]
  const { audio_url } = z
    .object({
      audio_url: z
        .string()
        .regex(
          /^https:\/\/(audio-cdn\.tarteel\.ai|audio\.qurancdn\.com|(?:download|mirrors)\.quranicaudio\.com)\//,
        ),
    })
    .parse(track)
  const file = `${chapter.padStart(3, '0')}.mp3`
  const record = full ? { track, timing: records[key] } : track

  if (
    audio_url ===
    `https://download.quranicaudio.com/qdc/siddiq_al-minshawi/mujawwad/${file}`
  ) {
    return {
      audio: `https://audio-cdn.tarteel.ai/quran/surah/minshawy/mujawwad/mp3/${file}`,
      text: `Full surah ${chapter} · QUL Mujawwad recording`,
      record,
    }
  }

  if (
    audio_url ===
    `https://audio-cdn.tarteel.ai/quran/surah/abubakr_dhaby_hafs_2020/${file}`
  ) {
    return {
      audio: `https://archive.org/download/abu-bakr-alzabi-r-hafs/${file}`,
      text: `Full surah ${chapter} · Alternate Hafs recording from Internet Archive`,
      record,
    }
  }

  const timing = z
    .object({ timestamp_from: z.number().nonnegative() })
    .safeParse(records[key])
  const start = full ? timing.data?.timestamp_from : undefined
  const url = start === undefined ? audio_url : `${audio_url}#t=${start / 1000}`
  const surahLabel =
    start === undefined ? `Full surah ${chapter}` : `Surah from ${key}`

  return {
    audio: url,
    text: full ? surahLabel : `Aayah ${key}`,
    record,
  }
}

async function loadFont(
  id: number,
  page: number,
  record: unknown,
  signal: AbortSignal,
  read?: PrivateLibrary,
) {
  const { font, source } = z
    .object({
      font: z.string().regex(/^\d+\.(woff2|ttf|otf)$/),
      source: z.string(),
    })
    .parse(record)
  const url = new URL(
    `${import.meta.env.BASE_URL}data/qul/downloads/library/${id}/${font}`,
    location.origin,
  )
  const face = await new FontFace(
    `qul-sample-${id}-${page}`,
    read
      ? await (await read(`library/${id}/${font}`, signal)).arrayBuffer()
      : `url("${url.href}")`,
  ).load()

  return { face, source }
}

const fonts = new Map([
  ['qpc-v1-glyphs-word-by-word', 'qpc-v1-font'],
  ['qpc-v1-glyph-codes-ayah-by-ayah', 'qpc-v1-font'],
  ['qpc-v2-glyph-word-by-word', 'qpc-v2-font'],
  ['qpc-v2-glyphs-ayah-by-ayah', 'qpc-v2-font'],
  ['v4-glyphs-with-tajweed-word-by-word', 'qpc-v4-tajweed-font'],
])

async function loadGlyph(
  font: string,
  reference: WordReference,
  record: unknown,
  signal: AbortSignal,
  read?: PrivateLibrary,
) {
  const edition = font === 'qpc-v1-font' ? 'qul-1405h' : 'qul-1421h'
  const page = getQulPassagePage(reference, edition)
  const id = getSource(font).id
  const [files, lines] = await Promise.all([
    readLibrary(`${id}/${page}`, signal, read),
    createQulSource(undefined, edition).loadLines(page, signal),
  ])
  const { text, verse_key } = z
    .object({ text: z.string(), verse_key: z.string().optional() })
    .parse(record)
  const words = lines.flatMap((line) =>
    line.type === 'ayah' ? line.tokens : [],
  )
  const start = words.findIndex(
    (word) => word.ref === `${getAayah(reference)}:1`,
  )
  const end = words.findIndex((word, index) => index >= start && !word.ref)
  const tokens = verse_key
    ? words.slice(start, end + 1)
    : words.filter((word) => word.ref === reference)

  if (
    start < 0 ||
    tokens.map((token) => token.glyph).join('') !== text.replace(/\s/g, '')
  ) {
    const codes = Array.from(text)
      .filter((char) => char.trim())
      .map((char) => `U+${char.codePointAt(0)?.toString(16).toUpperCase()}`)

    return {
      text: `Glyphs differ from the matching Mushaf page. Check the original record before reuse. ${codes.join(' ')}`,
      record,
    }
  }

  const { face, source } = await loadFont(
    id,
    page,
    z.record(z.string(), z.unknown()).parse(files)[page],
    signal,
    read,
  )

  return {
    text,
    record,
    glyph: { face, source, label: tokens.map((token) => token.text).join(' ') },
  }
}

export async function loadRecord(
  resource: QulResource,
  reference: WordReference,
  signal: AbortSignal,
  page = 1,
  files?: PrivateLibrary,
) {
  const chapter = ['mushaf-layout', 'font'].includes(resource.type)
    ? String(page)
    : reference.slice(0, reference.indexOf(':'))
  const records = z
    .record(z.string(), z.unknown())
    .parse(await readLibrary(`${resource.id}/${chapter}`, signal, files))
  const key = getAayah(reference)
  const value = records[reference] ?? records[key] ?? records[chapter]
  const record =
    typeof value === 'string' && Object.hasOwn(records, value)
      ? records[value]
      : value

  if (record === undefined) return null

  if (resource.type === 'recitation') return getTrack(records, chapter, key)

  if (
    resource.type === 'font' &&
    typeof record === 'object' &&
    record &&
    'font' in record
  ) {
    const { face, source } = await loadFont(
      resource.id,
      page,
      record,
      signal,
      files,
    )

    return { text: source, record, face }
  }

  const fields = z
    .object({
      text: z.string().optional(),
      t: z.string().optional(),
      theme: z.string().optional(),
      svg: z.string().optional(),
    })
    .safeParse(record)
  const svg =
    fields.data?.svg ?? fields.data?.text?.match(/^<svg[\s\S]*<\/svg>/)?.[0]
  if (svg)
    return {
      text: '',
      record,
      image: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    }
  const text =
    typeof record === 'string'
      ? record
      : (fields.data?.text ?? fields.data?.t ?? fields.data?.theme)

  if (!text) return { text: '', record }

  const font = fonts.get(resource.toParam)
  if (font) return loadGlyph(font, reference, record, signal, files)

  if (
    resource.type === 'quran-script' &&
    text.startsWith('https://static-cdn.tarteel.ai/qul/images/')
  ) {
    return { text: '', image: text, record }
  }

  const template = document.createElement('template')
  template.innerHTML = text.replace(/<\/(p|div|h[1-6])>|<br\s*\/?>/gi, '\n')

  return { text: template.content.textContent?.trim(), record }
}
