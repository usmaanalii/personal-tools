import { type QueryClient, useQuery } from '@tanstack/react-query'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import {
  getAayahReference,
  getRangePages,
} from '../src/features/study/study-mushaf-location'
import { containsWord, type Entry } from './enrolment'
import { getAssignedPassage } from './practice-passages'

export function PassageExcerpt({
  record,
  client,
}: {
  readonly record: Entry
  readonly client: QueryClient
}) {
  const { edition, first_aayah, last_aayah } = record
  const { data, isError } = useQuery(
    {
      queryKey: ['passage-excerpt', edition, first_aayah, last_aayah],
      queryFn: async ({ signal }) => {
        const source = createEditionSource(edition)
        const pages = await getRangePages(
          source,
          first_aayah,
          last_aayah,
          signal,
        )
        const tokens = await Promise.all(
          pages.map((page) => source.loadWords(page, { signal })),
        )
        const words = tokens
          .flat()
          .flatMap(({ ref, text }) =>
            ref && containsWord(record, ref) ? [{ ref, text }] : [],
          )
        const first = words[0]
        const last = words.at(-1)

        if (
          !first ||
          !last ||
          getAayahReference(first.ref) !== first_aayah.join(':') ||
          getAayahReference(last.ref) !== last_aayah.join(':')
        )
          throw new Error('Incomplete passage')

        const text = words.map((word) => word.text)

        if (text.length <= 6) return text.join(' ')

        return [...text.slice(0, 3), '…', ...text.slice(-3)].join(' ')
      },
      staleTime: Infinity,
    },
    client,
  )

  if (isError)
    return <span className="text-book-muted">{getAssignedPassage(record)}</span>

  return (
    <span
      dir="rtl"
      lang="ar"
      className="min-h-10 text-start font-serif text-xl leading-loose"
    >
      {data}
    </span>
  )
}
