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
  pageKey,
  startPage,
} from './enrolment'
import { NewPage } from './enrolment/new-page'
import { Recitations } from './recitations'
import { getGraduation, getToday } from './schedule'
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
  const selected =
    active.find((record) => pageKey(record) === selection) ?? active[0]
  const save = useMutation(
    {
      mutationFn: async (record: CompletedEntry) => {
        await completeRecitation({ accountId, getToken }, record)

        const updated = await listPages({ accountId, getToken }, null)
        const key = pageKey(record)
        const saved = updated.find((page) => pageKey(page) === key)

        const confirmed = saved && getCompletion(saved, record.scheduled_date)

        if (
          !confirmed ||
          (confirmed.repetitions ?? 0) < (record.repetitions ?? 0)
        )
          throw new Error('Missing saved recitation')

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
      {pages.length > 0 && (
        <nav
          aria-label="Hifz Revision Planner"
          className="flex gap-3 border-0 border-b border-solid border-book-rule"
        >
          {['Today', 'Progression'].map((name) => (
            <button
              type="button"
              key={name}
              className={tabButton}
              aria-current={view === name ? 'page' : undefined}
              onClick={() => setView(name)}
            >
              {name}
            </button>
          ))}
        </nav>
      )}

      <h2 className={viewHeading} ref={heading} tabIndex={-1}>
        {view}
      </h2>

      {pages.length === 0 && <p>No pages in your book yet</p>}

      {selected && view === 'Progression' && (
        <Progression
          pages={active}
          selected={selected}
          onSelect={(record) => setSelection(pageKey(record))}
        />
      )}

      {view === 'Progression' && <Graduated pages={pages} />}

      <Activity mode={view === 'Today' ? 'visible' : 'hidden'}>
        {selected && (
          <WeeklyCalendar
            pages={active}
            anchor={anchor}
            setAnchor={setAnchor}
            selected={selected}
            onSelect={(record) => setSelection(pageKey(record))}
            save={save}
            focusRow={Boolean(selection)}
          />
        )}

        {pages.length > 0 && (
          <Recitations
            pages={pages}
            today={getToday()}
            save={save}
            onSaved={(record, date) => {
              setSelection(pageKey(record))
              setAnchor(date)
            }}
          />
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
