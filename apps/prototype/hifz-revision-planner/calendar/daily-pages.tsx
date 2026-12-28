import { surahNames } from '@prototype/src/features/mushaf/surah-names'
import { type BookPage, pageKey } from '../enrolment'
import { PassagePreview } from '../passage-preview'

export function DailyPages({
  readings,
}: {
  readonly readings: readonly { readonly record: BookPage }[]
}) {
  const groups = Object.groupBy(readings, ({ record }) => record.first_aayah[0])

  return Object.entries(groups).map(([number, group]) => (
    <div
      key={number}
      className="flex flex-wrap items-center gap-x-3 [justify-content:inherit]"
    >
      <span className="font-book-slab font-bold">
        Surah {number} ·{' '}
        <bdi dir="rtl" lang="ar" className="font-sans text-lg">
          {surahNames[Number(number) - 1]}
        </bdi>
      </span>

      {group?.map(({ record }) => (
        <PassagePreview
          key={pageKey(record)}
          range={record}
          page={record.page}
        />
      ))}
    </div>
  ))
}
