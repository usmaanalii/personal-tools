import { BookSession } from './book-details'
import {
  RevisionClock,
  useRevisionClock,
  RevisionDeadline,
} from './revision-deadline'
import { FutureReadings } from './calendar/future'
import { Icon } from '@scratch-pages/ui'
import { queryOptions, useMutation, useQuery } from '@tanstack/react-query'
import { Activity, useLayoutEffect, useRef, useState } from 'react'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { WeeklyCalendar } from './calendar/weekly-calendar'
import { AllPages } from './calendar/progression'
import {
  type BookAccount,
  type CompletedEntry,
  completeRecitation,
  correctReading,
  getCompletion,
  listPages,
  loadCycleStart,
  matchesSalah,
  saveSalah,
  type SalahChange,
  pageKey,
  startPage,
} from './enrolment'
import { NewPage } from './enrolment/new-page'
import { Recitations } from './recitations'
import { formatBookDate } from './book-date'
import { ReadingActions, type EditReading } from './reading-link'
import { ReadingResults } from './reading-results'
import { StudyAccount, useReadingDrafts } from './reading-drafts'
import { getGraduation, getNextCycle } from './schedule'
import { primaryButton, tabButton, viewHeading } from './recitation-styles'

export function AccountBook({ accountId, getToken }: BookAccount) {
  const queryClient = useAccountQueryClient()
  const book = queryOptions({
    queryKey: ['hifz-pages', accountId],
    queryFn: async ({ signal }) => {
      const account = { accountId, getToken }
      const [records, cycleStart] = await Promise.all([
        listPages(account, signal),
        loadCycleStart(account, signal),
      ])

      return { records, cycleStart }
    },
  })
  const { data, isError: failed, refetch } = useQuery(book, queryClient)
  const pages = data?.records.map((record) => ({
    ...record,
    cycleStart: data.cycleStart,
  }))
  const clock = useRevisionClock(pages)
  const drafts = useReadingDrafts(
    { accountId, getToken },
    !!pages?.some((page) => page.completions.length),
  )
  const { today } = clock
  const [adding, setAdding] = useState(false)
  const [view, setView] = useState('Today')
  const [picked, setPicked] = useState('')
  const starting = useRef(false)
  const grid = useRef<HTMLDetailsElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const previousView = useRef(view)

  useLayoutEffect(() => {
    if (previousView.current === view) return

    previousView.current = view
    if (starting.current) {
      starting.current = false
      const today = heading.current?.closest('details')
      if (today) today.open = true
      document.getElementById('active-reading')?.focus()
      return
    }
    heading.current?.focus()
  }, [view])
  const retrying = useRef(false)
  const newPageButton = useRef<HTMLButtonElement>(null)
  const cancelled = useRef(false)

  useLayoutEffect(() => {
    if (!pages || !retrying.current) return

    retrying.current = false

    if (document.activeElement === document.body) heading.current?.focus()
  }, [pages])

  useLayoutEffect(() => {
    if (!adding && cancelled.current) {
      newPageButton.current?.focus()
      cancelled.current = false
    }
  }, [adding])

  const [selection, setSelection] = useState<string>()
  const [anchor, setAnchor] = useState<string>()
  const active = pages?.filter((page) => !getGraduation(page, today)) ?? []
  const scheduled = data?.cycleStart && pages ? pages : active
  const selected =
    scheduled.find((record) => pageKey(record) === selection) ?? scheduled[0]
  const progressing = active.find((record) => record === selected) ?? active[0]
  const salah = useMutation(
    {
      mutationFn: async (change: SalahChange) => {
        const account = { accountId, getToken }
        await saveSalah(account, change)

        const records = await listPages(account, null)
        const page = records.find(
          (item) => pageKey(item) === pageKey(change.page),
        )
        const attempts =
          change.scheduled === null
            ? page?.standalone
            : page && getCompletion(page, change.scheduled)?.[change.table]
        const saved = attempts?.some(
          (value) =>
            matchesSalah(value, change.passage) &&
            (!change.passage.attempt_id ||
              ('attempt_id' in value &&
                value.attempt_id === change.passage.attempt_id)),
        )

        if (saved !== (change.action === 'record'))
          throw new Error('Could not verify salah')

        queryClient.setQueryData(
          book.queryKey,
          (current) => current && { ...current, records },
        )
      },
    },
    queryClient,
  )
  const save = useMutation(
    {
      mutationFn: async (record: CompletedEntry) => {
        await completeRecitation({ accountId, getToken }, record)

        const updated = await listPages({ accountId, getToken }, null)
        const key = pageKey(record)
        const saved = updated.find((page) => pageKey(page) === key)

        const confirmed = saved && getCompletion(saved, record.scheduled_date)

        if (!confirmed) throw new Error('Missing saved recitation')

        queryClient.setQueryData(
          book.queryKey,
          (current) => current && { ...current, records: updated },
        )
      },
    },
    queryClient,
  )

  const edit: EditReading = async (page, read, changes) => {
    const saved = await correctReading(
      { accountId, getToken },
      page,
      read.scheduled_date,
      changes,
    )
    queryClient.setQueryData(
      book.queryKey,
      (current) =>
        current && {
          ...current,
          records: current.records.map((item) =>
            pageKey(item) === pageKey(page)
              ? {
                  ...item,
                  completions: item.completions.map((value) =>
                    value.scheduled_date === read.scheduled_date
                      ? { ...value, ...saved }
                      : value,
                  ),
                }
              : item,
          ),
        },
    )
  }

  useLayoutEffect(() => {
    if (save.isSuccess && document.activeElement === document.body)
      heading.current?.focus()
  }, [save.isSuccess])

  if (failed)
    return (
      <>
        <p role="alert">Couldn’t open your book.</p>

        <button
          type="button"
          className={primaryButton}
          onClick={() => {
            retrying.current = true
            void refetch()
          }}
        >
          <Icon name="retry" /> Retry
        </button>
      </>
    )

  if (!pages) return <p role="status">Opening your book…</p>

  const newPage = adding && (
    <NewPage
      onBack={() => {
        cancelled.current = true
        setView('Today')
        setAdding(false)
      }}
      onSave={async (record) => {
        await startPage({ accountId, getToken }, record)
        const added = { ...record, completions: [] }

        queryClient.setQueryData(
          book.queryKey,
          (current) =>
            current && {
              ...current,
              records: [
                added,
                ...current.records.filter(
                  (page) => pageKey(page) !== pageKey(record),
                ),
              ],
            },
        )
        setSelection(pageKey(added))
        setView('Today')
        setAdding(false)
      }}
    />
  )

  const content = (
    <ReadingActions
      value={{
        savePractice: salah.mutateAsync,
        edit,
        start: (page, date) => {
          starting.current = true
          setPicked(pageKey(page) + date)
          setView('Today')
        },
      }}
    >
      {newPage}

      {!adding && view === 'Progression' && (
        <div className="flex justify-between">
          <button
            type="button"
            className={`${tabButton} flex items-center gap-1`}
            onClick={() => setView('Today')}
          >
            <Icon name="back" /> Today
          </button>

          <button
            type="button"
            className={`${tabButton} flex items-center gap-1`}
            disabled={save.isPending}
            onClick={() => setAdding(true)}
          >
            <Icon name="add" /> New page
          </button>
        </div>
      )}

      {!adding && (view === 'Progression' || pages.length === 0) && (
        <h2 className={viewHeading} ref={heading} tabIndex={-1}>
          {view === 'Today' ? 'Today' : 'All pages'}
        </h2>
      )}

      {!adding && view === 'Progression' && data?.cycleStart && (
        <p className="text-book-muted">
          Next cycle ·{' '}
          {formatBookDate(getNextCycle(data.cycleStart, today), 'weekday')}
        </p>
      )}

      {!adding && pages.length === 0 && <p>No pages in your book yet</p>}

      {!adding && view === 'Progression' && (
        <AllPages
          save={salah}
          pages={pages}
          selected={progressing}
          onSelect={(record) => setSelection(pageKey(record))}
        />
      )}

      <Activity mode={!adding && view === 'Today' ? 'visible' : 'hidden'}>
        {pages.length === 0 && <RevisionDeadline />}

        {pages.length > 0 && (
          <Recitations
            drafts={drafts}
            heading={heading}
            picked={picked}
            setPicked={setPicked}
            pages={pages}
            save={save}
            onSaved={(record, date) => {
              if (
                !grid.current?.open ||
                !grid.current.parentElement?.closest('details[open]')
              )
                return
              setSelection(pageKey(record))
              setAnchor(date)
            }}
          />
        )}

        {selected && (
          <WeeklyCalendar
            grid={grid}
            pages={scheduled}
            anchor={anchor}
            setAnchor={setAnchor}
            selected={selected}
            onSelect={(record) => setSelection(pageKey(record))}
            save={save}
            focusRow={Boolean(selection)}
          />
        )}

        {selected && (
          <FutureReadings
            pages={scheduled}
            selected={selected}
            save={salah}
            onSelect={(page) => setSelection(pageKey(page))}
          />
        )}

        <ReadingResults
          drafts={drafts}
          edit={edit}
          pages={pages}
          save={salah}
        />

        <div className="flex items-center justify-between">
          {pages.length > 0 && (
            <nav aria-label="Hifz Revision Planner">
              <button
                type="button"
                className={`${tabButton} flex items-center gap-2`}
                onClick={() => setView('Progression')}
              >
                <span className="text-base">All pages</span>

                <span className="sr-only">Progression</span>
              </button>
            </nav>
          )}

          <button
            type="button"
            className={`${tabButton} flex items-center gap-1 text-book-mark!`}
            ref={newPageButton}
            disabled={save.isPending}
            onClick={() => setAdding(true)}
          >
            <Icon name="add" /> New page
          </button>
        </div>
      </Activity>
    </ReadingActions>
  )

  return (
    <BookSession value={accountId}>
      <StudyAccount value={{ accountId, getToken }}>
        <RevisionClock value={clock}>{content}</RevisionClock>
      </StudyAccount>
    </BookSession>
  )
}
