import { surahNames } from '@prototype/src/features/mushaf/surah-names'
import { type BookPage, pageKey } from '../enrolment'
import { PagePreview } from '../passage-preview'

export function DailyPages({
  readings,
}: {
  readonly readings: readonly { readonly record: BookPage }[]
}) {
  const groups = Object.groupBy(readings, ({ record }) => record.first_aayah[0])

  return Object.entries(groups).map(([number, group]) => (
    <fieldset
      key={number}
      className="m-0 mt-2 min-w-0 border-0 p-0 text-book-ink"
    >
      <legend className="p-0 font-book-slab font-bold">
        Surah {number} ·{' '}
        <bdi dir="rtl" lang="ar" className="font-sans text-lg">
          {surahNames[Number(number) - 1]}
        </bdi>
      </legend>

      <div className="flex flex-wrap gap-x-3">
        {group?.map(({ record }) => (
          <PagePreview key={pageKey(record)} record={record} />
        ))}
      </div>
    </fieldset>
  ))
}
