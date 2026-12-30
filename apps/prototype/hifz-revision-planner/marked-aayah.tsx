import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import {
  getAayahReference,
  getRangePages,
} from '../src/features/study/study-mushaf-location'
import type { Entry } from './enrolment'
import type { CurrentMark } from './practice'

const styles = {
  Mistake: 'text-book-mark bg-rose-100 border-solid',
  Peek: 'text-amber-950 bg-amber-100 border-dotted',
  Tashkeel: 'text-book-ink bg-book-square border-dashed',
}

export function MarkedAayah({
  edition,
  marks,
  onEdit,
}: {
  readonly edition: Entry['edition']
  readonly marks: readonly CurrentMark[]
  readonly onEdit?: (mark: CurrentMark) => void
}) {
  const client = useAccountQueryClient()
  const [expanded, setExpanded] = useState(false)
  const aayah = marks[0] ? getAayahReference(marks[0].ref) : ''
  const [surah, verse] = aayah.split(':')
  const { data: words } = useQuery(
    {
      queryKey: ['marked-aayah', edition, aayah],
      queryFn: async ({ signal }) => {
        const source = createEditionSource(edition)
        const location = [Number(surah), Number(verse)] as const
        const pages = await getRangePages(source, location, location, signal)
        const tokens = await Promise.all(
          pages.map((page) => source.loadWords(page, { signal })),
        )

        return tokens
          .flat()
          .filter(({ ref }) => ref && getAayahReference(ref) === aayah)
      },
      staleTime: Infinity,
      retry: false,
    },
    client,
  )
  const byRef = new Map(marks.map((m) => [m.ref, m]))
  const indices =
    words?.flatMap(({ ref }, i) => (ref && byRef.has(ref) ? [i] : [])) ?? []
  const kinds = [...new Set(marks.map((m) => m.kind))].join(' · ')
  if (!words || indices.length !== byRef.size)
    return <span>{marks.map((m) => `${m.kind} · ${m.ref}`).join(', ')}</span>
  const include = (i: number) =>
    expanded || indices.some((index) => Math.abs(index - i) <= 2)
  return (
    <div className="w-full">
      <div className="flex items-center gap-2 text-sm text-book-muted">
        <strong className="text-book-ink">Aayah {verse}</strong>

        {kinds}

        <button
          type="button"
          className="ms-auto min-h-11 cursor-pointer border-0 bg-transparent text-book-mark underline"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Excerpt' : 'Full aayah'}{' '}
          <span className="sr-only">
            {verse} · {kinds}
          </span>
        </button>
      </div>

      <div
        lang="ar"
        dir="rtl"
        className="text-start font-serif text-2xl leading-[2.1] text-book-ink"
      >
        {words.map(({ ref, text }, i) => {
          if (!include(i)) return null
          const mark = ref && byRef.get(ref)
          if (!mark) {
            const before = i > 0 && i === (indices[0] ?? 0) - 2 && !expanded
            const after = i < words.length - 1 && !include(i + 1)
            return (
              <span key={ref}>
                {' '}
                {before && '…\u00a0'}
                {text}
                {after && '\u00a0…'}{' '}
              </span>
            )
          }
          const highlight = (
            <mark
              key={ref}
              className={`rounded-sm border-0 border-b-2 px-1 py-1 ${styles[mark.kind]}`}
            >
              {text}
            </mark>
          )
          return onEdit ? (
            <button
              type="button"
              key={ref}
              className="min-h-11 min-w-11 cursor-pointer border-0 bg-transparent p-0 font-[family-name:inherit] text-[length:inherit]"
              onClick={() => onEdit(mark)}
            >
              {highlight}

              <span lang="en" dir="ltr" className="sr-only">
                Edit {mark.kind} {ref}
              </span>
            </button>
          ) : (
            <span key={ref}> {highlight} </span>
          )
        })}
      </div>
    </div>
  )
}
