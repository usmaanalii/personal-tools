import { useEffect, type ReactNode } from 'react'
import { z } from 'zod'
import type { QulResource } from './catalogue'
import { LayoutPreview } from './layout-preview'

const division = z.object({
  verses_count: z.number(),
  verse_mapping: z.record(z.string(), z.string()),
  surah_ruku_number: z.number().optional(),
})

function getOrdinal(number: number) {
  const category = new Intl.PluralRules('en', { type: 'ordinal' }).select(
    number,
  )
  const suffix = new Map([
    ['one', 'st'],
    ['two', 'nd'],
    ['few', 'rd'],
  ])

  return number + (suffix.get(category) ?? 'th')
}

function getReading(slug: string, record: unknown, aayah: string) {
  switch (slug) {
    case 'ayah-theme':
      return getTheme(record)
    case 'ayah':
      return getVerse(record)
    case 'sajda':
      return getSajdah(record)
    case 'topics':
      return getTopics(record, aayah)
    case 'similar-ayah':
      return getMatches(record, aayah)
    case 'mutashabihat-ul-quran':
      return getPhrases(record, aayah)
    case 'surah-names':
      return getSurah(record)
    case 'rub':
    case 'juz':
    case 'manzil':
    case 'ruku':
    case 'hizb':
      return getDivision(slug, record, aayah)
    default:
      return null
  }
}

function getTheme(record: unknown) {
  const theme = z
    .object({
      surah_number: z.number(),
      ayah_from: z.number(),
      ayah_to: z.number(),
    })
    .safeParse(record).data
  if (!theme) return null

  return (
    <h4 className="font-semibold text-ui-primary">
      Theme · {theme.surah_number}:{theme.ayah_from}
      {theme.ayah_to !== theme.ayah_from && `–${theme.ayah_to}`}
    </h4>
  )
}

function getVerse(record: unknown) {
  const verse = z
    .object({ verse_key: z.string(), words_count: z.number() })
    .safeParse(record).data
  if (!verse) return null

  return (
    <h4 className="font-semibold text-ui-primary">
      {verse.verse_key} · {verse.words_count}{' '}
      {verse.words_count === 1 ? 'word' : 'words'}
    </h4>
  )
}

function getSajdah(record: unknown) {
  const sajdah = z
    .object({
      sajdah_number: z.number(),
      sajdah_type: z.string(),
      verse_key: z.string(),
    })
    .safeParse(record).data
  if (!sajdah) return null

  return (
    <header className="border-s-2 border-ui-primary ps-4">
      <h4 className="text-2xl font-semibold">Sajdah {sajdah.sajdah_number}</h4>

      <p>
        {sajdah.verse_key} ·{' '}
        {sajdah.sajdah_type.replace(/^./, (first) => first.toUpperCase())}
      </p>
    </header>
  )
}

function getTopics(record: unknown, aayah: string) {
  const topics = z.array(z.string()).safeParse(record).data
  if (!topics?.length) return null

  return (
    <>
      <h4 className="font-semibold">Topics for {aayah}</h4>

      <ul
        aria-label={`Topics for ${aayah}`}
        className="m-0 flex list-none flex-wrap gap-2 p-0"
      >
        {[...new Set(topics)].map((topic) => (
          <li
            key={topic}
            dir="auto"
            className="rounded-ui-control bg-ui-background px-3 py-2"
          >
            {topic}
          </li>
        ))}
      </ul>
    </>
  )
}

function getMatches(record: unknown, aayah: string) {
  const matches = z
    .array(
      z.object({
        matched_ayah_key: z.string(),
        coverage: z.number(),
        matched_words_count: z.number(),
        score: z.number(),
      }),
    )
    .safeParse(record).data
  if (!matches?.length) return null

  return (
    <div>
      <h4 className="font-semibold">Similar to {aayah}</h4>

      <ul className="m-0 list-none divide-y divide-ui-border p-0">
        {matches.map((match) => (
          <li key={match.matched_ayah_key} className="space-y-2 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-1">
              <strong className="text-xl text-ui-primary">
                {match.matched_ayah_key}
              </strong>

              <span>
                {match.matched_words_count} matching{' '}
                {match.matched_words_count === 1 ? 'word' : 'words'}
              </span>
            </div>

            <div className="h-1 overflow-hidden rounded-full bg-ui-border">
              <div
                className="h-full bg-ui-primary"
                style={{ width: `${match.coverage}%` }}
              />
            </div>

            <p className="flex justify-between text-sm text-ui-muted">
              <span>{match.coverage}% coverage</span>

              <span>Score {match.score}</span>
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}

function getPhrases(record: unknown, aayah: string) {
  const phrases = z
    .array(
      z.object({
        id: z.number(),
        count: z.number(),
        ayahs: z.number(),
        surahs: z.number(),
        ayah: z.record(z.string(), z.array(z.tuple([z.number(), z.number()]))),
      }),
    )
    .safeParse(record).data

  return phrases?.map((phrase) => {
    const spans = Object.entries(phrase.ayah).map(([key, ranges]) => ({
      key,
      words: ranges.map((range) => range.join('–')).join(', '),
    }))

    return (
      <article key={phrase.id} className="border-s-2 border-ui-primary ps-3">
        <p className="text-sm text-ui-muted">
          Phrase {phrase.id} · {aayah}
        </p>

        <h4 className="my-1 text-xl font-semibold">
          Words {spans.find((span) => span.key === aayah)?.words}
        </h4>

        <p>
          {phrase.count} occurrences · {phrase.ayahs} aayahs · {phrase.surahs}{' '}
          {phrase.surahs === 1 ? 'surah' : 'surahs'}
        </p>

        <details>
          <summary className="cursor-pointer py-3 font-semibold text-ui-primary">
            All locations
          </summary>

          <dl className="divide-y divide-ui-border tabular-nums">
            {spans.map((span) => (
              <div key={span.key} className="flex justify-between py-2">
                <dt>{span.key}</dt>

                <dd>{span.words}</dd>
              </div>
            ))}
          </dl>
        </details>
      </article>
    )
  })
}

function getSurah(record: unknown) {
  const surah = z
    .object({
      id: z.number(),
      name: z.string(),
      name_arabic: z.string(),
      verses_count: z.number(),
      revelation_place: z.string(),
      revelation_order: z.number(),
    })
    .safeParse(record).data
  if (!surah) return null

  return (
    <header className="space-y-2 text-center">
      <p className="text-sm text-ui-muted">
        Surah {surah.id} · {surah.verses_count} aayahs
      </p>

      <p
        dir="rtl"
        lang="ar"
        className="font-serif text-4xl leading-relaxed text-ui-primary"
      >
        {surah.name_arabic}
      </p>

      <h4 className="text-xl font-semibold">{surah.name}</h4>

      <p>
        {surah.revelation_place.replace(/^./, (first) => first.toUpperCase())} ·{' '}
        {getOrdinal(surah.revelation_order)} in revelation order
      </p>
    </header>
  )
}

function getDivision(slug: string, record: unknown, aayah: string) {
  const section = division.safeParse(record).data
  const number = z.object({ [`${slug}_number`]: z.number() }).safeParse(record)
    .data?.[`${slug}_number`]
  if (!section || !number) return null

  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="m-0 text-2xl font-semibold">
          {slug.replace(/^./, (first) => first.toUpperCase())} {number}
        </h4>

        <span className="text-ui-muted">{section.verses_count} aayahs</span>
      </div>

      {section.surah_ruku_number && (
        <p>Ruku {section.surah_ruku_number} in this surah</p>
      )}

      <dl className="m-0 divide-y divide-ui-border tabular-nums">
        {Object.entries(section.verse_mapping).map(([chapter, range]) => (
          <div
            key={chapter}
            aria-current={aayah.startsWith(`${chapter}:`)}
            className="flex justify-between py-2 aria-current:font-semibold aria-current:text-ui-primary"
          >
            <dt>Surah {chapter}</dt>

            <dd>{range.replace('-', '–')}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

export function GlyphPreview({
  face,
  source,
  label,
  text,
}: {
  readonly face: FontFace
  readonly source: string
  readonly label: string
  readonly text: string
}) {
  useEffect(() => {
    document.fonts.add(face)

    return () => {
      document.fonts.delete(face)
    }
  }, [face])

  return (
    <>
      <small>{source}</small>

      <div
        role="img"
        aria-label={label}
        dir="rtl"
        lang="ar"
        className="text-center text-3xl leading-loose"
        style={{ fontFamily: face.family }}
      >
        {text}
      </div>
    </>
  )
}

function getTafsir(record: unknown, aayah: string, hasText: boolean) {
  const keys = z.object({ ayah_keys: z.array(z.string()) }).safeParse(record)
    .data?.ayah_keys
  const grouped = keys && keys.length > 1

  return (
    <>
      {grouped && (
        <h4 className="m-0 font-semibold text-ui-primary">
          Tafsir · {keys[0]} – {keys.at(-1)}
        </h4>
      )}

      {!hasText && <p>No commentary text in this download for {aayah}.</p>}
    </>
  )
}

export function ResourceRecord({
  resource,
  record,
  aayah,
  children,
}: {
  readonly resource: QulResource
  readonly record: unknown
  readonly aayah: string
  readonly children?: ReactNode
}) {
  function getPreview() {
    if (resource.type === 'mushaf-layout')
      return <LayoutPreview record={record} />
    if (resource.type === 'tafsir')
      return getTafsir(record, aayah, Boolean(children))

    return getReading(resource.toParam, record, aayah)
  }

  const reading = getPreview()

  return (
    <section
      aria-label={
        resource.type === 'mushaf-layout'
          ? 'Layout preview'
          : `Preview for ${aayah}`
      }
      className="grid min-w-0 grid-cols-1 gap-3 wrap-anywhere"
    >
      {reading}

      {children}

      {!reading && !children && (
        <p>Preview unavailable. Open the original record below.</p>
      )}

      <details className="border-t border-ui-border">
        <summary className="cursor-pointer py-3 font-semibold">
          Original record
        </summary>

        <textarea
          aria-label="Source JSON"
          rows={7}
          className="ui-field w-full font-mono text-sm"
          readOnly
          value={JSON.stringify(record, null, 2)}
        />
      </details>
    </section>
  )
}
