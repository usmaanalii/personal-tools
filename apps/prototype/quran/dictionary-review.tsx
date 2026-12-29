import { useState } from 'react'
import { FlagControl } from './word-tools'
import { usePrototypeSession } from '../src/app/prototype-layout'
import { browserFlags, type Flag, useAccountFlags } from './dictionary-flags'
import { Button } from '@scratch-pages/ui'
import { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'
import {
  occurrenceKey,
  type QuranWord,
} from '@scratch-pages/api-contracts/quran-reading'

const storageKey = 'quran.mufradat.review.v1'

function readFlags() {
  return browserFlags.parse(
    JSON.parse(localStorage.getItem(storageKey) ?? '[]'),
  )
}

type Selection = {
  readonly word: QuranWord
  readonly dictionary: Flag['dictionary']
  readonly articles: readonly (string | number)[]
  readonly status: string
}

export function DictionaryReview(selection: Selection) {
  const session = usePrototypeSession()
  const key = selection.dictionary + occurrenceKey(selection.word)

  if (!session) return null
  if (session.status === 'authenticated')
    return (
      <PrivateReview
        key={session.identity.id + key}
        account={session.identity.id}
        selection={selection}
      />
    )

  return <BrowserReview key={key} selection={selection} />
}

export function FlagLoadError({ retry }: { readonly retry: () => void }) {
  return (
    <div role="alert">
      Could not load your flags.{' '}
      <Button variant="ghost" onClick={retry}>
        Retry flags
      </Button>
    </div>
  )
}

function PrivateReview({
  account,
  selection,
}: {
  readonly account: string
  readonly selection: Selection
}) {
  const { query, change } = useAccountFlags(account, {
    dictionary: selection.dictionary,
    position: occurrenceKey(selection.word),
  })

  if (query.isPending) return <p role="status">Loading flags…</p>
  if (query.isError) return <FlagLoadError retry={() => void query.refetch()} />

  return (
    <Editor
      selection={selection}
      flags={query.data}
      resolved={query.data[0]?.resolved ?? false}
      busy={change.isPending}
      save={async (flag, remove) => {
        await change.mutateAsync({ action: remove ? 'remove' : 'save', flag })
      }}
    />
  )
}

function BrowserReview({ selection }: { readonly selection: Selection }) {
  const [flags, setFlags] = useState(() => {
    try {
      return readFlags()
    } catch {
      return null
    }
  })

  if (!flags)
    return (
      <p className="text-sm text-ui-muted">
        Review flags are unavailable in this browser.
      </p>
    )

  function save(flag: Flag, remove: boolean) {
    const others = readFlags().filter(
      (item) =>
        item.position !== flag.position || item.dictionary !== flag.dictionary,
    )
    const next = remove ? others : [...others, flag]

    localStorage.setItem(storageKey, JSON.stringify(next))
    setFlags(next)
  }

  return <Editor selection={selection} flags={flags} save={save} />
}

function Editor({
  selection,
  flags,
  busy,
  resolved,
  save,
}: {
  readonly resolved?: boolean
  readonly selection: Selection
  readonly flags: readonly Flag[]
  readonly busy?: boolean
  readonly save: (flag: Flag, remove: boolean) => void | Promise<void>
}) {
  const { word, dictionary, articles, status } = selection
  const position = occurrenceKey(word)
  const current = flags.find(
    (item) => item.position === position && item.dictionary === dictionary,
  )
  const [note, setNote] = useState(current?.note ?? '')
  const [message, setMessage] = useState('')
  const synced = busy !== undefined
  const summary = current ? 'Flagged for review' : 'Flag for review'
  const submit = current ? 'Update flag' : 'Save flag'

  async function changeFlag(action: 'save' | 'remove') {
    const flag = {
      dictionary,
      position,
      arabic: word.arabic,
      lookups: dictionaryLookups(word.grammar),
      articles: [...articles],
      status,
      note: note.trim(),
    }

    try {
      await save(flag, action === 'remove')
    } catch {
      setMessage(
        synced
          ? 'Could not save changes to your account.'
          : 'Could not save changes in this browser.',
      )

      return
    }

    setNote(action === 'remove' ? '' : flag.note)
    const confirmation = synced
      ? 'Flag saved to your account.'
      : 'Flag saved in this browser.'
    setMessage(action === 'remove' ? 'Flag removed.' : confirmation)
  }

  return (
    <FlagControl>
      <details className="contents text-sm">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-semibold text-ui-primary hover:underline">
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill={current ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          >
            <path d="M4 22V4q4-3 8 0t8 0v11q-4 3-8 0t-8 0" />
          </svg>

          {resolved ? 'Resolved flag' : summary}
        </summary>

        <div className="box-border max-h-[35dvh] w-full overflow-auto border-y border-ui-border px-1">
          <p className="text-ui-muted">
            {synced
              ? 'Private to your account. Review flags across devices in Read.'
              : 'Saved only in this browser. Download your flags to share them.'}
          </p>

          <label className="my-2 block">
            Review note
            <textarea
              className="mt-1 block box-border w-full rounded border border-ui-border p-2 font-ui-body text-base"
              dir="auto"
              disabled={busy}
              value={note}
              rows={3}
              onChange={(event) => {
                setNote(event.target.value)
                setMessage('')
              }}
            />
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => changeFlag('save')}
            >
              {resolved ? 'Save and reopen' : submit}
            </Button>

            {current && (
              <Button
                disabled={busy}
                variant="ghost"
                onClick={() => changeFlag('remove')}
              >
                Remove flag
              </Button>
            )}

            <DownloadFlags flags={flags} />
          </div>

          <p aria-live="polite">{message}</p>
        </div>
      </details>
    </FlagControl>
  )
}

export function DownloadFlags({ flags }: { readonly flags: readonly Flag[] }) {
  if (!flags.length) return null

  return (
    <a
      className="inline-flex min-h-11 items-center text-ui-primary underline"
      download="dictionary-flags.json"
      href={
        'data:application/json;charset=utf-8,' +
        encodeURIComponent(JSON.stringify(flags, null, 2))
      }
    >
      Download flags ({flags.length})
    </a>
  )
}
