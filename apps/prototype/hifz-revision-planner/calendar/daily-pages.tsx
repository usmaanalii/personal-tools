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
      aria-label={surahNames[Number(number) - 1]}
      dir="rtl"
      className="m-0 flex min-w-0 items-start gap-1 border-0 border-solid border-book-rule/50 px-0 py-2 text-book-ink [&+&]:border-t"
    >
      <bdi
        lang="ar"
        className="w-[22%] shrink-0 pt-1 font-sans text-lg font-bold wrap-anywhere"
      >
        {surahNames[Number(number) - 1]}
      </bdi>

      <div className="grid min-w-0 max-w-64 flex-1 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))]">
        {group?.map(({ record }) => (
          <PagePreview key={pageKey(record)} record={record} compact />
        ))}
      </div>
    </fieldset>
  ))
}
