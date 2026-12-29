import { Button, Input } from '@scratch-pages/ui'
import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { pageCount } from '../src/features/mushaf/mushaf-pages'
import {
  studyEditionSchema,
  describeStudyLocation,
} from '@prototype/src/features/study/study-passages'
import { getLocalReviewDate } from './study-review-schedule'
import { useWordFormFocus } from './mushaf/use-word-form-focus'

const kinds = z.enum(['Wrong wording', 'Forgotten word', 'Vowel error'])
const marks = {
  'Wrong wording': (
    <span aria-hidden="true" className="text-red-600">
      ×
    </span>
  ),
  'Forgotten word': (
    <span aria-hidden="true" className="text-amber-900">
      □
    </span>
  ),
  'Vowel error': (
    <span aria-hidden="true" className="text-orange-600">
      △
    </span>
  ),
}

const observation = z.object({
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
type Observation = Readonly<z.infer<typeof observation>>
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

function getHistories(items: readonly Observation[]) {
  const latest = new Map(items.map((item) => [getDifficulty(item), item]))

  return [...latest].map(([id, item]) => ({
    id,
    item,
    history: items
      .filter((row) => getDifficulty(row) === id)
      .sort((a, b) => b.date.localeCompare(a.date)),
  }))
}

function DailyCounts({ items }: { readonly items: readonly Observation[] }) {
  const dates = [...new Set(items.map((item) => item.date))].sort()
  const rows = dates.map((date) => ({
    date,
    count: items.filter((item) => item.date === date).length,
  }))
  const peak = Math.max(...rows.map((row) => row.count))

  return (
    <table className="w-full text-left text-sm tabular-nums">
      <caption className="text-left font-semibold">Mistakes by date</caption>

      <thead>
        <tr>
          <th>Date</th>

          <th>Count</th>
        </tr>
      </thead>

      <tbody>
        {rows.map(({ date, count }) => (
          <tr key={date}>
            <th scope="row" className="font-normal">
              {date}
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

export function StudyMistakes({
  accountId,
  draft,
  onFinish,
  onOpen,
  unavailable,
}: {
  readonly unavailable: boolean
  readonly onOpen: (item: Observation, trigger: HTMLButtonElement) => void
  readonly accountId: string
  readonly draft: MistakeDraft | undefined
  readonly onFinish: () => void
}) {
  const key = `study-mistakes:${accountId}`
  const heading = useWordFormFocus<HTMLHeadingElement>(draft?.word)
  const [items, setItems] = useState(() => readMistakes(key))
  const [failed, setFailed] = useState(false)

  function update(change: (rows: readonly Observation[]) => Observation[]) {
    const current = readMistakes(key)

    if (!current) {
      setFailed(true)

      return false
    }

    try {
      const next = change(current)
      localStorage.setItem(key, JSON.stringify(next))
      setItems(next)
      setFailed(false)

      return true
    } catch {
      setFailed(true)

      return false
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return

    const data = new FormData(event.currentTarget)
    const saved = update((current) => {
      const item = observation.parse({
        ...draft,
        word: draft.word.ref,
        text: draft.word.text,
        ...Object.fromEntries(data),
      })

      return [...current.filter((row) => row.id !== item.id), item]
    })

    if (saved) onFinish()
  }

  return (
    <div className="grid min-w-0 gap-4">
      {draft && (
        <form
          onSubmit={save}
          className="grid min-w-0 grid-cols-1 gap-3 wrap-anywhere rounded-ui-card border border-ui-border bg-ui-surface p-2 sm:p-4"
        >
          <h3 tabIndex={-1} ref={heading} className="font-semibold">
            Record mistake · <bdi lang="ar">{draft.word.text}</bdi> ·{' '}
            {draft.word.ref}
          </h3>

          <p>{describeStudyLocation(draft)}</p>

          <p className="text-sm">
            Saved for this account in this browser only.
          </p>

          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend>Mistake type</legend>

            {kinds.options.map((kind) => (
              <label key={kind} className="flex min-h-11 items-center gap-2">
                <input type="radio" name="kind" value={kind} required />
                {marks[kind]} {kind}
              </label>
            ))}
          </fieldset>

          <label htmlFor="mistake-date" className="grid min-w-0 gap-1">
            Date
            <Input
              id="mistake-date"
              type="date"
              name="date"
              required
              defaultValue={getLocalReviewDate(new Date())}
            />
          </label>

          <label htmlFor="mistake-explanation" className="grid min-w-0 gap-1">
            Explanation (optional)
            <Input id="mistake-explanation" name="explanation" dir="auto" />
          </label>

          <div className="flex flex-wrap gap-2">
            <Button type="submit">Save mistake</Button>

            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setFailed(false)
                onFinish()
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {failed && <p role="alert">Could not save mistake. Try again.</p>}

      {!items && (
        <p role="alert">
          Could not read mistakes on this device.{' '}
          <Button onClick={() => setItems(readMistakes(key))}>Retry</Button>
        </p>
      )}

      {items && items.length > 0 && (
        <>
          <DailyCounts items={items} />

          {getHistories(items).map(({ id, item, history }) => (
            <section
              key={id}
              aria-label={`${item.kind} · ${item.word}`}
              className="grid gap-2 border-t border-ui-border py-3"
            >
              <h3 className="font-semibold">
                {marks[item.kind]} {item.kind} ·{' '}
                <bdi lang="ar">{item.text}</bdi> · {item.word}
              </h3>

              <p>
                {history.length}{' '}
                {history.length === 1 ? 'occurrence' : 'occurrences'}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <span>{item.resolved ? 'Resolved' : 'Open'}</span>

                <Button
                  variant="outline"
                  onClick={() =>
                    update((rows) =>
                      rows.map((row) =>
                        getDifficulty(row) === id
                          ? { ...row, resolved: !item.resolved }
                          : row,
                      ),
                    )
                  }
                >
                  {item.resolved ? 'Reopen' : 'Resolve'}
                </Button>
              </div>

              <ol>
                {history.map((row) => (
                  <li key={row.id}>
                    <time>{row.date}</time>

                    <Button
                      variant="ghost"
                      disabled={unavailable || Boolean(draft)}
                      onClick={(event) => onOpen(row, event.currentTarget)}
                      aria-label={`Open word · ${describeStudyLocation(row)} · ${row.word} on ${row.date}`}
                    >
                      Open word · {describeStudyLocation(row)}
                    </Button>

                    {row.explanation && (
                      <p dir="auto" className="wrap-anywhere">
                        {row.explanation}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </>
      )}
    </div>
  )
}
