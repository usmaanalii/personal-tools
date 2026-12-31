import { useState } from 'react'
import {
  Button,
  DialogRoot,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  IconButton,
} from '@scratch-pages/ui'
import { usePrototypeSession } from '../src/app/prototype-layout'
import { type Flag, useAccountFlags } from './dictionary-flags'
import type { WordReference } from '@scratch-pages/api-contracts/quran-word-details'
import { DownloadFlags, FlagLoadError } from './dictionary-review'

const names = { 'hans-wehr': 'Hans Wehr', lane: 'Lane’s', mufradat: 'Mufradāt' }

type FlagLink = {
  readonly onOpenFlag: (reference: WordReference, flag: Flag) => void
}

function getResultLabel(status: string) {
  switch (status) {
    case 'scan':
      return 'Scan only'
    case 'available':
      return 'Entries found'
    case 'ambiguous':
      return 'Multiple possible entries'
    case 'missing':
      return 'No match'
    default:
      return 'Unverified lookup'
  }
}

export function ReviewQueue({ onOpenFlag }: FlagLink) {
  const session = usePrototypeSession()

  if (session?.status !== 'authenticated') return null

  return (
    <DialogRoot key={session.identity.id}>
      <DialogTrigger asChild>
        <Button variant="outline" className="shrink-0">
          Review flags
        </Button>
      </DialogTrigger>

      <ReviewQueueContent
        account={session.identity.id}
        onOpenFlag={onOpenFlag}
      />
    </DialogRoot>
  )
}

export function ReviewQueueContent({
  account,
  onOpenFlag,
  onCloseAutoFocus,
}: FlagLink & {
  readonly account: string
  readonly onCloseAutoFocus?: () => void
}) {
  return (
    <DialogContent
      className="p-4 wrap-anywhere"
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <header className="flex items-center justify-between gap-3">
        <DialogTitle className="m-0">Dictionary flags</DialogTitle>

        <DialogClose asChild>
          <IconButton icon="close" label="Close flags" />
        </DialogClose>
      </header>

      <FlagList account={account} onOpenFlag={onOpenFlag} />
    </DialogContent>
  )
}

function FlagList({
  account,
  onOpenFlag,
}: FlagLink & { readonly account: string }) {
  const { query, change } = useAccountFlags(account)
  const [resolved, setResolved] = useState(false)

  if (query.isPending) return <p role="status">Loading flags…</p>
  if (query.isError) return <FlagLoadError retry={() => void query.refetch()} />

  const flags = query.data.filter((flag) => flag.resolved === resolved)
  const count = query.data.filter((flag) => flag.resolved).length
  const action = resolved ? 'Reopen' : 'Resolve'
  const busy = query.isFetching || change.isPending

  function refresh() {
    change.reset()
    void query.refetch()
  }

  return (
    <>
      <div className="my-3 flex flex-wrap gap-2">
        <Button
          size="compact"
          variant={resolved ? 'outline' : 'primary'}
          aria-pressed={!resolved}
          onClick={() => setResolved(false)}
        >
          Open ({query.data.length - count})
        </Button>

        <Button
          size="compact"
          variant={resolved ? 'primary' : 'outline'}
          aria-pressed={resolved}
          onClick={() => setResolved(true)}
        >
          Resolved ({count})
        </Button>

        <Button
          size="compact"
          variant="ghost"
          aria-label="Refresh flags"
          disabled={busy}
          onClick={refresh}
        >
          Refresh
        </Button>
      </div>

      {change.isError && (
        <p role="alert">
          Could not update the flag. Refresh to check for changes.
        </p>
      )}

      {flags.length === 0 && (
        <p role="status">
          {resolved ? 'No resolved flags.' : 'No open flags.'}
        </p>
      )}

      <ul className="m-0 list-none p-0">
        {flags.map((flag) => {
          const [chapter, verse, word] = flag.position.split(':')

          return (
            <li
              className="border-t border-ui-border py-3"
              key={flag.dictionary + flag.position}
            >
              <div className="flex items-center justify-between gap-2">
                <strong>{names[flag.dictionary]}</strong>

                <bdi lang="ar" dir="rtl" translate="no" className="text-xl">
                  {flag.arabic}
                </bdi>
              </div>

              {flag.note && (
                <p dir="auto" className="my-2 whitespace-pre-wrap">
                  {flag.note}
                </p>
              )}

              <div className="text-sm leading-relaxed text-ui-muted">
                {flag.lookups.map(({ lemma, root }) => (
                  <div
                    className="flex flex-wrap gap-3"
                    key={lemma + ':' + root}
                  >
                    {lemma && (
                      <span>
                        Lemma{' '}
                        <bdi lang="ar" dir="rtl">
                          {lemma}
                        </bdi>
                      </span>
                    )}

                    {root && (
                      <span>
                        Root{' '}
                        <bdi lang="ar" dir="rtl">
                          {root}
                        </bdi>
                      </span>
                    )}
                  </div>
                ))}

                <span>{getResultLabel(flag.status)}</span>

                {flag.articles.length > 0 && (
                  <span> · IDs {flag.articles.join(', ')}</span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <DialogClose asChild>
                  <Button
                    variant="ghost"
                    size="compact"
                    onClick={() =>
                      onOpenFlag(
                        {
                          chapter: Number(chapter),
                          verse: Number(verse),
                          position: Number(word),
                        },
                        flag,
                      )
                    }
                  >
                    Open aayah {chapter}:{verse}, word {word}
                  </Button>
                </DialogClose>

                <Button
                  variant="outline"
                  disabled={busy}
                  aria-label={
                    action + ' ' + names[flag.dictionary] + ' ' + flag.position
                  }
                  onClick={() =>
                    change.mutate({
                      action: resolved ? 'reopen' : 'resolve',
                      flag,
                    })
                  }
                >
                  {action}
                </Button>
              </div>
            </li>
          )
        })}
      </ul>

      <DownloadFlags flags={query.data} />
    </>
  )
}
