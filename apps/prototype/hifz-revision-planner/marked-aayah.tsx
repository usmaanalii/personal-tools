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
  mark,
}: {
  readonly edition: Entry['edition']
  readonly mark: CurrentMark
}) {
  const client = useAccountQueryClient()
  const [expanded, setExpanded] = useState(false)
  const aayah = getAayahReference(mark.ref)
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
  const index = words?.findIndex(({ ref }) => ref === mark.ref) ?? -1

  if (!words || index < 0)
    return (
      <span>
        {mark.kind} · {mark.ref}
      </span>
    )

  const start = expanded ? 0 : Math.max(0, index - 2)
  const end = expanded ? words.length : index + 3

  return (
    <button
      type="button"
      className="block w-full cursor-pointer border-0 bg-transparent px-0 py-2 text-start text-sm text-book-muted hover:bg-book-wash/40"
      aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}
    >
      <span className="float-end underline">
        {expanded ? 'Excerpt' : 'Full aayah'}{' '}
        <span className="sr-only">
          {verse}, word {index + 1}
        </span>
      </span>
      <strong className="me-2 text-book-ink">{mark.kind}</strong> Aayah {verse}
      <span
        lang="ar"
        dir="rtl"
        className="mt-1 block text-start font-serif text-2xl leading-[2.1] text-book-ink"
      >
        {start > 0 && '… '}

        {words.slice(start, end).map(({ ref, text }) =>
          ref === mark.ref ? (
            <mark
              key={ref}
              className={`rounded-sm border-0 border-b-2 px-1 py-1 ${styles[mark.kind]}`}
            >
              {text}
            </mark>
          ) : (
            <span key={ref}> {text} </span>
          ),
        )}

        {end < words.length && ' …'}
      </span>
    </button>
  )
}
