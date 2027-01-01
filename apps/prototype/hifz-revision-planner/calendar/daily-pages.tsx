import { surahNames } from '@prototype/src/features/mushaf/surah-names'
import { type BookPage, type Reading, pageKey } from '../enrolment'
import { mistakeLabel } from '../practice'
import { PagePreview } from '../passage-preview'
import { useRevisionDay } from '../revision-deadline'
import { formatBookDate } from '../book-date'

function getStatus(date: string, today: string) {
  if (date < today) return 'Overdue'
  if (date === today) return 'Today'

  return 'Upcoming'
}

export function DailyPages({
  readings,
}: {
  readonly readings: readonly {
    readonly record: BookPage
    readonly date: string
    readonly read?: Reading | undefined
  }[]
}) {
  const { today } = useRevisionDay()
  const groups = Object.groupBy(readings, ({ record }) => record.first_aayah[0])

  return Object.entries(groups).map(([number, group]) => (
    <fieldset
      key={number}
      aria-label={surahNames[Number(number) - 1]}
      dir="rtl"
      className="m-0 flex min-w-0 items-start gap-1 border-0 border-solid border-book-rule/50 px-0 py-2 text-book-ink [&+&]:border-t"
    >
      <div className="w-[22%] shrink-0">
        <bdi
          lang="ar"
          className="block min-h-14 pt-1 font-sans text-lg font-bold wrap-anywhere"
        >
          {surahNames[Number(number) - 1]}
        </bdi>

        {group?.some(({ read }) => read) && (
          <span className="block border-0 border-t border-dotted border-book-rule pt-1 text-sm text-book-muted">
            Mistakes
          </span>
        )}
      </div>

      <div className="grid min-w-0 max-w-64 flex-1 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))]">
        {group?.map(({ record, read, date }) => (
          <div key={pageKey(record)} className="grid content-start text-center">
            <PagePreview
              record={record}
              read={read}
              practiceDate={date === today ? today : undefined}
              dayLabel={`${formatBookDate(date, 'weekday')} · ${getStatus(date, today)}`}
            />

            {read && (
              <span className="border-0 border-t border-dotted border-book-rule pt-1 text-sm text-book-muted">
                <span aria-hidden="true">{read.mistakes ?? '—'}</span>

                <span className="sr-only">
                  Page {record.page} · {mistakeLabel(read.mistakes)}
                </span>
              </span>
            )}
          </div>
        ))}
      </div>
    </fieldset>
  ))
}
