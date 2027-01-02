import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { loadPracticePassages, getAssignedPassage } from './practice-passages'
import type { CurrentMark } from './practice'
import {
  type BookPage,
  pageKey,
  getPageRange,
  containsWord,
  type AayahRange,
} from './enrolment'
import { backButton, field, disclosure } from './recitation-styles'
import { PassagePreview } from './passage-preview'

type Reading = BookPage['completions'][number]

export function SalahPassage({
  page,
  range,
  marks,
  controls,
  saved = [],
}: {
  readonly page: BookPage
  readonly range: AayahRange
  readonly saved?: Reading['salah']
  readonly marks: readonly CurrentMark[]
  readonly controls: (range: AayahRange) => React.ReactNode
}) {
  const [first, setFirst] = useState(range.first_aayah.join(':'))
  const [last, setLast] = useState(range.last_aayah.join(':'))
  const selected =
    containsWord(page, first) && containsWord(page, last)
      ? getPageRange(page, first, last)
      : undefined

  return (
    <div className="grid w-full gap-1">
      {saved.map((item) => {
        const recorded = {
          first_aayah: item.from_aayah,
          last_aayah: item.to_aayah,
        }
        const reference = getAssignedPassage(recorded)

        if (selected && reference === getAssignedPassage(selected)) return null

        return (
          <div key={reference} className="grid gap-1">
            <strong>{reference}</strong>

            <PassagePreview
              record={page}
              range={recorded}
              practiceMarks={marks}
            >
              {controls(recorded)}
            </PassagePreview>

            {controls(recorded)}
          </div>
        )
      })}

      <details>
        <summary className={disclosure}>Change passage</summary>

        <div className="grid grid-cols-2 gap-2">
          <label className={field}>
            First aayah
            <input
              value={first}
              onChange={(event) => setFirst(event.target.value)}
            />
          </label>

          <label className={field}>
            Last aayah
            <input
              value={last}
              onChange={(event) => setLast(event.target.value)}
            />
          </label>
        </div>

        <button
          type="button"
          className={backButton}
          onClick={() => {
            setFirst(page.first_aayah.join(':'))
            setLast(page.last_aayah.join(':'))
          }}
        >
          Whole passage
        </button>
      </details>

      {!selected && (
        <span role="alert">
          Enter a range within {getAssignedPassage(page)}.
        </span>
      )}

      {selected &&
        getAssignedPassage(selected) !== getAssignedPassage(range) && (
          <strong>Selected · {getAssignedPassage(selected)}</strong>
        )}

      {selected && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <PassagePreview record={page} range={selected} practiceMarks={marks}>
            {controls(selected)}
          </PassagePreview>

          {controls(selected)}
        </div>
      )}
    </div>
  )
}

export function PracticePassages({
  controls,
  saved,
  page,
  marks = [],
}: {
  readonly page: BookPage
  readonly controls: (range: AayahRange) => React.ReactNode
  readonly marks: readonly CurrentMark[] | undefined
  readonly saved: Reading['salah']
}) {
  const client = useAccountQueryClient()
  const { data, isError } = useQuery(
    {
      enabled: marks.length > 0,
      queryKey: ['practice-layout', pageKey(page), marks],
      queryFn: ({ signal }) => loadPracticePassages(page, marks, signal),
    },
    client,
  )

  if (!marks.length || isError) {
    return (
      <>
        <strong>
          Suggested for salah · Whole passage · {getAssignedPassage(page)}
        </strong>

        {isError && (
          <span>Couldn’t locate all marks. Context unavailable.</span>
        )}

        <SalahPassage
          page={page}
          range={page}
          marks={marks}
          saved={saved}
          controls={controls}
        />
      </>
    )
  }

  if (!data) return null

  const suggestions = data.map(({ range }) => getAssignedPassage(range))

  function getSavedPassages(index: number) {
    return saved?.filter((item) => {
      const passage = getAssignedPassage({
        first_aayah: item.from_aayah,
        last_aayah: item.to_aayah,
      })
      const suggestion = suggestions.indexOf(passage)

      return (suggestion === -1 ? 0 : suggestion) === index
    })
  }

  return data.map((suggestion, index) => (
    <div className="grid gap-1" key={suggestion.reason}>
      <strong>
        Suggested for salah · {getAssignedPassage(suggestion.range)}
      </strong>

      <span>{suggestion.reason}</span>

      {suggestion.missingPrevious && (
        <span>Previous aayah outside this assignment.</span>
      )}

      {suggestion.missingNext && (
        <span>Following aayah outside this assignment.</span>
      )}

      <SalahPassage
        page={page}
        range={suggestion.range}
        marks={marks}
        saved={getSavedPassages(index)}
        controls={controls}
      />
    </div>
  ))
}
