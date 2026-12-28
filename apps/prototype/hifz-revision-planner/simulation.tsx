import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import type { BookPage, CompletedEntry, Entry } from './enrolment'
import {
  buildSchedule,
  getCalendarDate,
  getGraduation,
  getNextCycle,
  getToday,
} from './schedule'
import { Graduated, Progression } from './calendar/progression'
import { formatBookDate } from './book-date'
import { Recitations } from './recitations'
import { ReadingResults } from './reading-results'
import { SampleScreenshot } from './screenshot-review'
import { backButton, gridButton, viewHeading } from './recitation-styles'
import sample from './sample-291.png'
import revision from './sample-297.png'

const sampleImage = { url: sample, page: 291 }

const cycleStart = '2026-12-20'
const before = '2026-12-29'
const boundary = getNextCycle(cycleStart, before)
const revisionDate = '2027-01-04'
const revisionImage = { url: revision, page: 297 }

function buildCyclePage(entry: Entry): BookPage {
  const completions = buildSchedule(entry.start_date)
    .filter((day) => day.activity === 'Recite' && day.date <= before)
    .map(({ date }) => ({
      scheduled_date: date,
      completed_date: date,
      mistakes: null,
    }))

  return { ...entry, cycleStart, completions }
}

const cycleEntries: readonly Entry[] = [
  {
    edition: 'qul-1405h',
    page: revisionImage.page,
    first_aayah: [18, 28],
    last_aayah: [18, 34],
    start_date: '2026-10-15',
  },
  {
    edition: 'qul-1405h',
    page: 301,
    first_aayah: [18, 62],
    last_aayah: [18, 74],
    start_date: '2026-10-17',
  },
]

export function CycleSimulation() {
  const [today, setToday] = useState(before)
  const [attempt, setAttempt] = useState(0)
  const [pages] = useState(() => cycleEntries.map(buildCyclePage))
  const active = pages.filter((page) => !getGraduation(page, today))
  const [selected, setSelected] = useState<BookPage>()
  const current = active.find((page) => page === selected) ?? active[0]

  return (
    <>
      <h2 className={viewHeading}>Cycle simulation</h2>

      <p className="text-book-muted">
        Switch dates to see when pages 297 and 301 graduate. These sample
        readings stay separate from your book.
      </p>

      <fieldset className="m-0 flex min-w-0 gap-2 border-0 p-0">
        <legend className="sr-only">Simulation date</legend>

        {[before, boundary, revisionDate].map((date) => (
          <button
            type="button"
            className={`${gridButton} aria-pressed:bg-book-wash`}
            key={date}
            aria-pressed={date === today}
            onClick={() => setToday(date)}
          >
            {formatBookDate(date, 'weekday')}
          </button>
        ))}
      </fieldset>

      <p role="status" className="text-book-muted">
        Next cycle ·{' '}
        {formatBookDate(getNextCycle(cycleStart, today), 'weekday')}
      </p>

      {current && (
        <Progression
          pages={active}
          today={today}
          selected={current}
          onSelect={setSelected}
        />
      )}

      {today === revisionDate ? (
        <SampleRevision key={attempt} pages={pages} />
      ) : (
        <Graduated pages={pages} today={today} />
      )}

      {today === revisionDate && (
        <button
          type="button"
          className={backButton}
          onClick={() => setAttempt((value) => value + 1)}
        >
          Reset simulation
        </button>
      )}

      <a className={backButton} href="./">
        Exit simulation
      </a>
    </>
  )
}

function SampleRevision({ pages }: { readonly pages: readonly BookPage[] }) {
  const client = useAccountQueryClient()
  const [completed, setCompleted] = useState<CompletedEntry>()
  const save = useMutation(
    {
      mutationFn: async (record: CompletedEntry) => setCompleted(record),
    },
    client,
  )
  const revised = pages.map((page) => {
    if (page.page !== completed?.page) return page

    return { ...page, completions: [...page.completions, completed] }
  })

  return (
    <>
      <SampleScreenshot value={revisionImage}>
        <Recitations
          pages={revised}
          today={revisionDate}
          save={save}
          onSaved={() => {}}
        />
      </SampleScreenshot>

      <Graduated pages={revised} today={revisionDate} />
    </>
  )
}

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
