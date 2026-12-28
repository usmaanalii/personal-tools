import { type ReactNode, useId } from 'react'
import { surahNames } from '@prototype/src/features/mushaf/surah-names'
import type { BookPage } from '../enrolment'

export function SurahRows<Row extends { readonly record: BookPage }>({
  rows,
  columns,
  children,
}: {
  readonly rows: readonly Row[]
  readonly columns: number
  readonly children: (row: Row) => ReactNode
}) {
  const id = useId()
  const groups = Object.groupBy(rows, ({ record }) => record.first_aayah[0])

  return Object.entries(groups).map(([number, group]) => {
    if (!group) throw new Error('Missing surah group')

    const label = `${id}-surah-${number}`
    const pages = [...group].sort((a, b) => a.record.page - b.record.page)

    return (
      <tbody key={number} aria-labelledby={label}>
        <tr className="[--book-row:var(--color-book-square)]">
          <th
            id={label}
            scope="rowgroup"
            colSpan={columns}
            className="bg-book-square px-2 py-2 text-start"
          >
            <span className="sticky start-2 inline-block whitespace-nowrap font-book-slab">
              Surah {number} ·{' '}
              <bdi lang="ar" dir="rtl" className="font-sans text-lg">
                {surahNames[Number(number) - 1]}
              </bdi>
            </span>
          </th>
        </tr>

        {pages.map(children)}
      </tbody>
    )
  })
}
