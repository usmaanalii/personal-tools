import {
  Button,
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  Icon,
  Input,
} from '@scratch-pages/ui'
import { DayPicker, type ChevronProps } from 'react-day-picker'
import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import {
  defaultQulEdition,
  editionLabels,
  wordReferenceSchema,
} from '../src/features/mushaf/mushaf-source'
import { pageCount } from '../src/features/mushaf/mushaf-pages'
import {
  studyEditionSchema,
  describeStudyLocation,
} from '@prototype/src/features/study/study-passages'
import { getLocalReviewDate } from './study-review-schedule'
import { WordSheet } from './mushaf/word-sheet'

const kinds = z.enum(['Wrong wording', 'Forgotten word', 'Vowel error'])
const mistakeDate = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

export const observation = z.object({
  id: z.uuid(),
  edition: studyEditionSchema,
  page: z.int().min(1).max(pageCount),
  word: wordReferenceSchema,
  text: z.string(),
  kind: kinds,
  date: z.iso.date(),
  explanation: z.string(),
  resolved: z.boolean().default(false),
})
export type Observation = Readonly<z.infer<typeof observation>>
export type MistakeDraft = Pick<Observation, 'id' | 'edition' | 'page'> & {
  readonly word: MushafWordActivation
}

function readMistakes(key: string) {
  try {
    return z
      .array(observation)
      .parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
  } catch {
    return null
  }
}

function getDifficulty(item: Observation) {
  return `${item.word}:${item.kind}`
}

function getEntries(items: readonly Observation[]) {
  const days = Object.groupBy(items, (row) => row.date)

  return Object.entries(days)
    .sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([, entries = []]) =>
      entries
        .map((row, index) => ({
          row,
          label: entries.length > 1 ? getEntryLabel(index) : '',
        }))
        .reverse(),
    )
}

function getEntryLabel(index: number) {
  return ['First entry', 'Second entry'][index] ?? `Entry ${index + 1}`
}

function getResolutionHint(history: ReturnType<typeof getEntries>) {
  if (history.length === 1) return 'Keeps this entry'

  if (history.length === 2 && history[0]?.row.date !== history[1]?.row.date)
    return 'Keeps both dates'

  return `Keeps all ${history.length} entries`
}

function getHistories(items: readonly Observation[]) {
  const latest = new Map(items.map((item) => [getDifficulty(item), item]))

  return [...latest].map(([id, item]) => ({
    id,
    item,
    history: getEntries(items.filter((row) => getDifficulty(row) === id)),
  }))
}

function DailyCounts({ items }: { readonly items: readonly Observation[] }) {
  const dates = [...new Set(items.map((item) => item.date))].sort().reverse()
  const rows = dates.map((date) => ({
    date,
    count: items.filter((item) => item.date === date).length,
  }))
  const peak = Math.max(...rows.map((row) => row.count))

  return (
    <table className="w-full text-left tabular-nums">
      <caption className="sr-only">Mistakes by date</caption>

      <thead className="sr-only">
        <tr>
          <th>Date</th>

          <th>Count</th>
        </tr>
      </thead>

      <tbody>
        {rows.map(({ date, count }) => (
          <tr key={date}>
            <th scope="row" className="w-1/2 py-1 font-normal">
              <time dateTime={date}>{mistakeDate.format(new Date(date))}</time>
            </th>

            <td>
              <div className="flex items-center gap-2">
                {count}

                <div aria-hidden="true" className="flex-1">
                  <div
                    className="h-2 rounded-full bg-ui-primary"
                    style={{ width: `${(100 * count) / peak}%` }}
                  />
                </div>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function describeMistakePage(item: Pick<Observation, 'edition' | 'page'>) {
  const page = describeStudyLocation(item)

  if (item.edition === defaultQulEdition) return page

  return `${editionLabels[item.edition]} · ${page}`
}

export function RecordedMistake({
  item,
  onReturn,
}: {
  readonly item: Observation
  readonly onReturn: () => void
}) {
  const date = mistakeDate.format(new Date(item.date))

  return (
    <fieldset
      aria-label="Recorded mistake"
      className="m-0 grid min-w-0 items-center gap-x-3 border-0 border-t border-solid border-ui-border p-0 text-sm min-[380px]:grid-cols-[auto_1fr]"
    >
      <Button
        size="compact"
        variant="ghost"
        className="flex-wrap justify-between! gap-y-0! px-0! py-1! text-base! text-ui-primary! min-[380px]:flex-col min-[380px]:items-start!"
        onClick={onReturn}
      >
        <span className="flex items-center gap-1">
          <Icon name="previous" />
          <span className="sr-only">Return to</span> Mistake history
        </span>{' '}
        <time
          className="text-sm font-normal text-ui-muted min-[380px]:pl-6"
          dateTime={item.date}
        >
          {date}
        </time>
      </Button>

      <div className="leading-tight min-[380px]:border-l min-[380px]:border-ui-border min-[380px]:pl-3">
        <strong className="block font-serif text-base">{item.kind}</strong>

        <span className="block text-ui-muted">
          {describeMistakePage(item)} · {item.word}
        </span>
      </div>
    </fieldset>
  )
}

function focusNote(input: HTMLInputElement | null) {
  input?.focus()
}

const calendarDay = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full' })
const monthButton =
  'grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-ui-primary hover:bg-ui-primary/10'

function MonthChevron({ orientation }: ChevronProps) {
  return <Icon name={orientation === 'left' ? 'previous' : 'next'} />
}

function MistakeDate() {
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(() => new Date())
  const value = getLocalReviewDate(date)

  function choose(day: Date) {
    setDate(day)
    setOpen(false)
  }

  return (
    <DialogRoot open={open} onOpenChange={setOpen}>
      <input type="hidden" name="date" value={value} />

      <DialogTrigger asChild>
        <Button
          variant="ghost"
          className="justify-between! px-0! py-2! text-ui-foreground!"
        >
          Date{' '}
          <span className="flex items-center gap-2 font-medium text-ui-primary tabular-nums">
            <Icon name="calendar" />

            {mistakeDate.format(new Date(value))}
          </span>
        </Button>
      </DialogTrigger>

      <DialogContent
        overlayClassName="z-52! bg-ui-foreground/35!"
        className="z-53! w-[min(100%,22rem)]! p-1 min-[340px]:p-3"
        onOpenAutoFocus={(event) => {
          if (!(event.currentTarget instanceof HTMLElement)) return

          const selected = event.currentTarget.querySelector<HTMLButtonElement>(
            '[aria-selected="true"] button',
          )

          if (!selected) return

          event.preventDefault()
          selected.focus()
        }}
      >
        <DialogTitle className="sr-only">Choose date</DialogTitle>

        <DayPicker
          mode="single"
          required
          selected={date}
          defaultMonth={date}
          onSelect={choose}
          weekStartsOn={1}
          navLayout="around"
          labels={{
            labelDayButton: (day, { today, selected }) =>
              [
                today && 'Today',
                calendarDay.format(day),
                selected && 'selected',
              ]
                .filter(Boolean)
                .join(', '),
          }}
          components={{ Chevron: MonthChevron }}
          classNames={{
            month: 'grid grid-cols-[auto_1fr_auto] items-center text-center',
            month_caption: 'font-serif text-xl font-bold',
            button_previous: monthButton,
            button_next: monthButton,
            month_grid: 'col-span-full w-full table-fixed border-collapse',
            weekday: 'h-9 text-sm font-medium text-ui-muted',
            day: 'p-0',
            day_button:
              'h-11 w-full cursor-pointer rounded-full border-0 bg-transparent font-ui-body text-base text-ui-foreground tabular-nums hover:bg-ui-primary/10 focus-visible:-outline-offset-2!',
            selected:
              '*:bg-ui-primary! *:font-bold *:text-ui-on-primary! *:focus-visible:outline-ui-on-primary!',
            today: '*:underline *:underline-offset-4',
          }}
        />

        <div className="mt-2 flex justify-between border-t border-ui-border pt-1">
          <Button
            variant="ghost"
            className="text-ui-primary!"
            onClick={() => choose(new Date())}
          >
            Today
          </Button>

          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </DialogRoot>
  )
}

function MistakeNote() {
  const [adding, setAdding] = useState(false)

  if (!adding) {
    return (
      <Button
        type="button"
        icon="add"
        variant="ghost"
        className="justify-self-start px-0! text-ui-primary!"
        onClick={() => setAdding(true)}
      >
        Add a note
      </Button>
    )
  }

  return (
    <label htmlFor="mistake-explanation" className="grid min-w-0 gap-1">
      Explanation (optional)
      <Input
        ref={focusNote}
        id="mistake-explanation"
        name="explanation"
        dir="auto"
      />
    </label>
  )
}

export function StudyMistakes({
  accountId,
  draft,
  openingId,
  failedId,
  onLog,
  onFinish,
  onOpen,
  unavailable,
}: {
  readonly unavailable: boolean
  readonly openingId: string | undefined
  readonly failedId: string | undefined
  readonly onOpen: (item: Observation, trigger: HTMLButtonElement) => void
  readonly accountId: string
  readonly draft: MistakeDraft | undefined
  readonly onLog: () => void
  readonly onFinish: (result: 'saved' | 'cancelled') => void
}) {
  const key = `study-mistakes:${accountId}`
  const [items, setItems] = useState(() => readMistakes(key))
  const [expanded, setExpanded] = useState<string>()
  const [showCounts, setShowCounts] = useState(false)
  const [failedSave, setFailedSave] = useState<string>()

  function update(
    id: string,
    change: (rows: readonly Observation[]) => Observation[],
  ) {
    const current = readMistakes(key)

    if (!current) {
      setFailedSave(id)

      return false
    }

    try {
      const next = change(current)
      localStorage.setItem(key, JSON.stringify(next))
      setItems(next)
      setFailedSave(undefined)

      return true
    } catch {
      setFailedSave(id)

      return false
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return

    const data = new FormData(event.currentTarget)
    const saved = update(draft.id, (current) => {
      const item = observation.parse({
        ...draft,
        word: draft.word.ref,
        text: draft.word.text,
        explanation: '',
        ...Object.fromEntries(data),
      })

      return [...current.filter((row) => row.id !== item.id), item]
    })

    if (saved) onFinish('saved')
  }

  function cancel() {
    setFailedSave(undefined)
    onFinish('cancelled')
  }

  function renderEntry({ row, label }: ReturnType<typeof getEntries>[number]) {
    const date = mistakeDate.format(new Date(row.date))
    const retry = failedId === row.id
    const action = retry ? 'Retry' : 'Open word'

    return (
      <li
        key={row.id}
        aria-label={date}
        className="grid grid-cols-[1fr_auto] items-center"
      >
        <Button
          variant="ghost"
          className="w-full justify-between! px-2! font-medium! text-ui-foreground! focus-visible:-outline-offset-2!"
          disabled={unavailable && openingId !== row.id}
          aria-disabled={unavailable}
          onClick={(event) => !unavailable && onOpen(row, event.currentTarget)}
        >
          <span className="sr-only">
            {action} · {describeMistakePage(row)} · {row.word} on
          </span>{' '}
          <span className="grid min-w-0 gap-1 text-left">
            <time dateTime={row.date}>{date}</time>{' '}
            {label && <span className="text-sm text-ui-muted">{label}</span>}{' '}
            {row.explanation && (
              <bdi className="text-sm font-normal wrap-anywhere">
                {row.explanation}
              </bdi>
            )}
          </span>
          {openingId !== row.id && (
            <span className="flex items-center gap-1 text-ui-primary">
              <Icon name={retry ? 'retry' : 'next'} />

              {retry && <span aria-hidden="true">Retry</span>}
            </span>
          )}
        </Button>

        {openingId === row.id && (
          <span role="status" className="shrink-0 text-sm text-ui-muted">
            Opening page…
          </span>
        )}

        {retry && (
          <p
            role="alert"
            className="col-span-full mt-0 mb-2 flex items-center gap-2 px-2 text-sm text-ui-primary"
          >
            <Icon name="alert" /> Couldn’t open page {row.page}.
          </p>
        )}
      </li>
    )
  }

  if (draft) {
    return (
      <WordSheet
        word={draft.word}
        title="Log mistake"
        action={
          <Button
            form={draft.id}
            type="submit"
            size="compact"
            aria-label="Save mistake"
            className="px-5! text-base!"
          >
            Save
          </Button>
        }
        onClose={cancel}
      >
        <form
          id={draft.id}
          onSubmit={save}
          className="grid min-w-0 grid-cols-1 gap-1 wrap-anywhere"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-2 border-b border-ui-border py-1">
            <span className="text-sm">
              {describeMistakePage(draft)}

              <span className="block text-ui-muted">{draft.word.ref}</span>
            </span>

            <bdi lang="ar" className="text-3xl">
              {draft.word.text}
            </bdi>
          </div>

          <fieldset className="m-0 grid min-w-0 grid-cols-3 gap-1.5 border-0 px-0 py-2">
            <legend className="sr-only">Mistake type</legend>

            {kinds.options.map((kind) => (
              <label
                key={kind}
                className="relative flex min-h-11.5 cursor-pointer items-center justify-center rounded-ui-control border border-solid border-ui-border px-1 py-2 text-center text-sm leading-snug text-balance hover:bg-ui-primary/5 has-checked:border-ui-primary has-checked:bg-ui-primary/10 has-checked:font-bold has-checked:text-ui-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ui-focus forced-colors:has-checked:underline"
              >
                <input
                  className="absolute inset-0 m-0 size-full cursor-pointer opacity-0"
                  type="radio"
                  name="kind"
                  value={kind}
                  required
                />

                {kind}
              </label>
            ))}
          </fieldset>

          <MistakeDate />

          {failedSave === draft.id && (
            <p
              role="alert"
              className="m-0 flex items-center gap-2 text-ui-primary"
            >
              <Icon name="alert" /> Could not save mistake. Try again.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <MistakeNote />

            <Button type="button" variant="ghost" onClick={cancel}>
              Cancel
            </Button>
          </div>
        </form>
      </WordSheet>
    )
  }

  return (
    <div className="min-w-0">
      <div className="flex min-h-11 flex-wrap items-center justify-between">
        <h2
          tabIndex={-1}
          className="m-0! font-serif text-xl min-[360px]:text-2xl"
        >
          Mistake history
        </h2>

        {items && items.length > 0 && (
          <Button
            icon="add"
            aria-label="Log mistakes"
            variant="ghost"
            size="compact"
            className="gap-1! text-base! text-ui-primary!"
            disabled={unavailable}
            onClick={onLog}
          >
            Log
          </Button>
        )}
      </div>

      {!items && (
        <p role="alert">
          Could not read mistakes on this device.{' '}
          <Button onClick={() => setItems(readMistakes(key))}>Retry</Button>
        </p>
      )}

      {items?.length === 0 && (
        <div className="grid clear-both justify-items-center gap-3 py-6 text-center">
          <strong className="font-serif text-lg">
            No mistakes saved in this browser.
          </strong>

          <p className="m-0">Choose a word on the page to start.</p>

          <Button onClick={onLog} disabled={unavailable}>
            Log mistakes
          </Button>
        </div>
      )}

      {items && items.length > 0 && (
        <>
          <Button
            icon="calendar"
            variant="ghost"
            aria-expanded={showCounts}
            className="group w-full px-1! text-ui-foreground!"
            onClick={() => setShowCounts(!showCounts)}
          >
            Daily counts
            <span className="ml-auto flex text-ui-primary group-aria-expanded:rotate-90">
              <Icon name="next" />
            </span>
          </Button>

          {showCounts && <DailyCounts items={items} />}

          {getHistories(items).map(({ id, item, history }) => (
            <section
              key={id}
              aria-label={`${item.kind} · ${item.word}`}
              className="border-t border-ui-border"
            >
              <h3 className="m-0">
                <Button
                  variant="ghost"
                  aria-expanded={expanded === id}
                  disabled={openingId !== undefined}
                  onClick={() => setExpanded(expanded === id ? undefined : id)}
                  className="group grid! w-full grid-cols-[auto_1fr_auto] gap-y-0! px-0! text-left text-ui-foreground!"
                >
                  <span className="flex text-ui-primary group-aria-expanded:rotate-90">
                    <Icon name="next" />
                  </span>

                  <span className="font-serif text-lg">{item.kind}</span>

                  <bdi
                    lang="ar"
                    className="max-w-28 text-right text-3xl font-normal wrap-anywhere"
                  >
                    {item.text}
                  </bdi>

                  <span className="col-start-2 text-sm font-normal text-ui-muted">
                    <span>
                      {history.length}{' '}
                      {history.length === 1 ? 'occurrence' : 'occurrences'}
                    </span>

                    {item.resolved ? ' · Resolved' : ' · Open'}
                  </span>

                  <span className="text-right text-sm font-normal text-ui-muted">
                    {item.word}
                  </span>
                </Button>
              </h3>

              {expanded === id && (
                <>
                  <ol className="m-0 list-none divide-y divide-ui-border border-y border-ui-border p-0">
                    {history.map(renderEntry)}
                  </ol>

                  <Button
                    variant="ghost"
                    className="gap-3! px-1! py-2! text-left text-ui-primary!"
                    aria-describedby={
                      item.resolved ? undefined : 'resolve-history'
                    }
                    onClick={() =>
                      update(id, (rows) =>
                        rows.map((row) =>
                          getDifficulty(row) === id
                            ? { ...row, resolved: !item.resolved }
                            : row,
                        ),
                      )
                    }
                  >
                    <span className="flex rounded-full border border-solid border-current">
                      <Icon name={item.resolved ? 'undo' : 'check'} />
                    </span>

                    {item.resolved ? 'Reopen' : 'Mark resolved'}
                  </Button>

                  {!item.resolved && (
                    <p
                      id="resolve-history"
                      className="mt-0 mb-2 ml-10 text-sm text-ui-muted"
                    >
                      {getResolutionHint(history)}
                    </p>
                  )}

                  {failedSave === id && (
                    <p role="alert" className="mt-0 text-ui-primary">
                      {item.resolved
                        ? 'Couldn’t reopen this mistake.'
                        : 'Couldn’t mark this mistake as resolved.'}
                    </p>
                  )}
                </>
              )}
            </section>
          ))}
        </>
      )}
    </div>
  )
}
