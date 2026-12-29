import { Icon } from '@scratch-pages/ui'
import { queryOptions, useMutation, useQuery } from '@tanstack/react-query'
import { Activity, useLayoutEffect, useRef, useState } from 'react'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { WeeklyCalendar } from './calendar/weekly-calendar'
import { Graduated, Progression } from './calendar/progression'
import {
  type BookAccount,
  type CompletedEntry,
  completeRecitation,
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
import { ReadingResults } from './reading-results'
import { getGraduation, getToday, getNextCycle } from './schedule'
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
  const [adding, setAdding] = useState(false)
  const [view, setView] = useState('Today')
  const heading = useRef<HTMLHeadingElement>(null)
  const previousView = useRef(view)

  useLayoutEffect(() => {
    if (previousView.current === view) return

    previousView.current = view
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
  const active = pages?.filter((page) => !getGraduation(page)) ?? []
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
        const read = page && getCompletion(page, change.scheduled)
        const saved = page?.completions.some((item) =>
          item.salah?.some((value) => matchesSalah(value, change.passage)),
        )

        if (!read?.salah || saved !== (change.action === 'record'))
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

  useLayoutEffect(() => {
    if (save.isSuccess && !selected && document.activeElement === document.body)
      heading.current?.focus()
  }, [save.isSuccess, selected])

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

  if (adding)
    return (
      <NewPage
        onBack={() => {
          cancelled.current = true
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
          setAdding(false)
        }}
      />
    )

  return (
    <>
      {view === 'Progression' && (
        <button
          type="button"
          className={tabButton}
          onClick={() => setView('Today')}
        >
          Today
        </button>
      )}

      {(view === 'Progression' || pages.length === 0) && (
        <h2 className={viewHeading} ref={heading} tabIndex={-1}>
          {view === 'Today' ? 'Today' : 'All pages'}
        </h2>
      )}

      {view === 'Progression' && data?.cycleStart && (
        <p className="text-book-muted">
          Next cycle ·{' '}
          {formatBookDate(getNextCycle(data.cycleStart, getToday()), 'weekday')}
        </p>
      )}

      {pages.length === 0 && <p>No pages in your book yet</p>}

      {progressing && view === 'Progression' && (
        <Progression
          pages={active}
          selected={progressing}
          onSelect={(record) => setSelection(pageKey(record))}
        />
      )}

      {view === 'Progression' && <Graduated pages={pages} />}

      <Activity mode={view === 'Today' ? 'visible' : 'hidden'}>
        {pages.length === 0 && (
          <time dateTime={getToday()} className="block mt-1 text-book-muted">
            {formatBookDate(getToday(), 'full')}
          </time>
        )}

        {pages.length > 0 && (
          <Recitations
            heading={heading}
            pages={pages}
            today={getToday()}
            save={save}
            onSaved={(record, date) => {
              setSelection(pageKey(record))
              setAnchor(date)
            }}
          />
        )}

        {selected && (
          <WeeklyCalendar
            pages={scheduled}
            anchor={anchor}
            setAnchor={setAnchor}
            selected={selected}
            onSelect={(record) => setSelection(pageKey(record))}
            save={save}
            focusRow={Boolean(selection)}
          />
        )}

        <ReadingResults pages={pages} save={salah} completed={save.isSuccess} />

        {pages.length > 0 && (
          <nav aria-label="Hifz Revision Planner">
            <button
              type="button"
              className={`${tabButton} flex w-full items-center justify-between mb-4`}
              onClick={() => setView('Progression')}
            >
              <span className="text-base">All pages</span>

              <span className="font-sans text-book-muted">Progression</span>
            </button>
          </nav>
        )}

        <button
          type="button"
          className={primaryButton}
          ref={newPageButton}
          disabled={save.isPending}
          onClick={() => setAdding(true)}
        >
          <Icon name="add" /> New page
        </button>
      </Activity>
    </>
  )
}
