import { Icon } from '@scratch-pages/ui'
import { chapters } from '../src/features/mushaf/surah-names'
import { useAayahWords } from './aayah-words'
import { formatBookDate } from './book-date'
import { useBookSection } from './book-details'
import {
  hasRepeatedPassage,
  pageKey,
  type BookPage,
  type Reading,
} from './enrolment'
import { mistakeLabel } from './practice'
import { getAssignedPassage } from './practice-passages'
import { readingTime } from './reading-insights'
import { dueLabel, ReadingLink } from './reading-link'
import { bookRow, rowSummary, summaryCount } from './recitation-styles'

function OpeningAayah({
  page,
  showReference,
}: {
  readonly page: BookPage
  readonly showReference: boolean
}) {
  const aayah = page.first_aayah.join(':')
  const { data, isError } = useAayahWords(page.edition, aayah)
  if (isError || data?.length === 0)
    return showReference ? <span>{getAssignedPassage(page)}</span> : null
  if (!data) return null
  const excerpt = data.slice(0, 10)
  return (
    <span
      lang="ar"
      dir="rtl"
      className="line-clamp-2 text-start font-serif text-xl leading-loose"
    >
      {excerpt.map(({ ref, text }, index) => (
        <span key={ref}>
          {index > 0 && ' '}

          <span className="inline-block">{text}</span>
        </span>
      ))}

      {(data.length > excerpt.length || aayah !== page.last_aayah.join(':')) &&
        ' …'}
    </span>
  )
}

export function CompletedReadings({
  group,
  readings,
  pages,
  initial,
}: {
  readonly group: 'today' | 'yesterday'
  readonly readings: readonly { page: BookPage; read: Reading }[] | undefined
  readonly pages: readonly BookPage[]
  readonly initial?: boolean
}) {
  const section = useBookSection(`completed-${group}`, initial)
  if (!readings?.length) return null
  return (
    <details
      {...section}
      className={`${bookRow} [&>button]:bg-book-paper [&>button]:hover:bg-book-wash [&>button]:py-3 [&>button+button]:border-t [&>button+button]:border-solid [&>button+button]:border-book-rule`}
    >
      <summary className={rowSummary}>
        <span>Completed {group}</span>

        <small className={summaryCount}>
          {readings.length} {readings.length === 1 ? 'reading' : 'readings'}
        </small>
      </summary>

      {section.open &&
        readings.map(({ page, read }) => {
          const repeatedPage =
            pages.filter((p) => p.page === page.page).length > 1
          const detail = [readingTime(read), dueLabel(read)]
            .filter(Boolean)
            .join(' · ')
          return (
            <ReadingLink
              page={page}
              read={read}
              key={pageKey(page) + read.scheduled_date}
            >
              <Icon name="check" />

              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <strong className="block font-book-slab text-base">
                    Page {page.page} · {chapters[page.first_aayah[0] - 1]}
                  </strong>

                  <span>
                    {read.mistakes === 0
                      ? 'No mistakes'
                      : mistakeLabel(read.mistakes)}
                  </span>
                </span>

                {repeatedPage && (
                  <span className="block">
                    {getAssignedPassage(page)}

                    {hasRepeatedPassage(pages, page) &&
                      ` · Started ${formatBookDate(page.start_date, 'full')}`}
                  </span>
                )}

                {detail && (
                  <span className="block text-book-muted">{detail}</span>
                )}

                <OpeningAayah page={page} showReference={!repeatedPage} />
              </span>
            </ReadingLink>
          )
        })}
    </details>
  )
}
