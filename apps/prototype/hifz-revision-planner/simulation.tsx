import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import type { BookPage, CompletedEntry } from './enrolment'
import { getCalendarDate, getToday } from './schedule'
import { Recitations } from './recitations'
import { ReadingResults } from './reading-results'
import { SampleScreenshot } from './screenshot-review'
import { backButton, viewHeading } from './recitation-styles'
import sample from './sample-291.png'

const sampleImage = { url: sample, page: 291 }

export function Simulation() {
  const [attempt, setAttempt] = useState(0)

  return (
    <>
      <h2 className={viewHeading}>Simulation</h2>

      <p className="text-book-muted">
        Try a reading on page 291. Nothing here changes your book.
      </p>

      <div className="flex justify-between">
        <a className={backButton} href="./">
          Exit simulation
        </a>

        <button
          className={backButton}
          type="button"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Reset simulation
        </button>
      </div>

      <SampleReading key={attempt} />
    </>
  )
}

function SampleReading() {
  const client = useAccountQueryClient()
  const [today] = useState(getToday)
  const [completions, setCompletions] = useState<BookPage['completions']>([])
  const pages: BookPage[] = [
    {
      edition: 'qul-1405h',
      page: sampleImage.page,
      first_aayah: [17, 87],
      last_aayah: [17, 96],
      start_date: getCalendarDate(today, -1),
      completions,
    },
  ]
  const save = useMutation(
    {
      mutationFn: async (record: CompletedEntry) => setCompletions([record]),
    },
    client,
  )

  return (
    <>
      <SampleScreenshot value={sampleImage}>
        <Recitations
          pages={pages}
          today={today}
          save={save}
          onSaved={() => {}}
        />
      </SampleScreenshot>

      <ReadingResults pages={pages} save={save} />
    </>
  )
}
