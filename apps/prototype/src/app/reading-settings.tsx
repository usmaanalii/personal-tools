import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '@scratch-pages/ui'
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import {
  defaultQulEdition,
  editionLabels,
  editionSchema,
  type MushafSource,
} from '../features/mushaf/mushaf-source'
import type { ReaderAuth } from './reader-account'
import { useAccountQueryClient } from './use-account-query-client'

export const ReadingEdition =
  createContext<MushafSource['edition']>(defaultQulEdition)

export function useReadingEdition() {
  return useContext(ReadingEdition)
}

type ReadingAccount = {
  readonly accountId: string
  readonly reading: NonNullable<ReaderAuth['reading']>
}

function useReadingAccount({ accountId, reading }: ReadingAccount) {
  const client = useAccountQueryClient()

  useEffect(() => {
    function refresh(event: PageTransitionEvent) {
      if (event.persisted)
        void client.invalidateQueries({ queryKey: ['reading', accountId] })
    }

    window.addEventListener('pageshow', refresh)

    return () => window.removeEventListener('pageshow', refresh)
  }, [client, accountId])

  return useQuery(
    {
      queryKey: ['reading', accountId],
      queryFn: () => reading.load(accountId),
    },
    client,
  )
}

export function AccountReading({
  children,
  ...account
}: ReadingAccount & { readonly children: ReactNode }) {
  const settings = useReadingAccount(account)

  if (settings.isPending)
    return (
      <main>
        <p role="status">Loading page…</p>
      </main>
    )
  if (settings.isError)
    return (
      <main>
        <p role="alert">Could not load reading settings.</p>

        <Button onClick={() => void settings.refetch()}>Retry</Button>
      </main>
    )

  return (
    <ReadingEdition key={settings.data} value={settings.data}>
      {children}
    </ReadingEdition>
  )
}

export function ReadingSettings(account: ReadingAccount) {
  const settings = useReadingAccount(account)
  const client = useAccountQueryClient()
  const [draft, setDraft] = useState<MushafSource['edition']>()
  const save = useMutation(
    {
      mutationFn: (edition: MushafSource['edition']) =>
        account.reading.save(account.accountId, edition),
      networkMode: 'always',
    },
    client,
  )

  if (settings.isPending) return <p role="status">Loading reading settings…</p>
  if (settings.isError)
    return (
      <p role="alert">
        Could not load reading settings.{' '}
        <Button onClick={() => void settings.refetch()}>Retry</Button>
      </p>
    )

  const edition = draft ?? settings.data

  return (
    <section className="mb-8 grid gap-3" aria-labelledby="reading-heading">
      <h2 id="reading-heading" className="m-0 text-xl font-bold">
        Reading
      </h2>

      <label className="grid gap-1">
        Mushaf edition
        <select
          className="ui-field min-h-11"
          value={edition}
          disabled={save.isPending}
          onChange={(event) => {
            setDraft(editionSchema.parse(event.currentTarget.value))
            save.reset()
          }}
        >
          {editionSchema.options.map((value) => (
            <option key={value} value={value}>
              {editionLabels[value]}
            </option>
          ))}
        </select>
      </label>

      <Button disabled={save.isPending} onClick={() => save.mutate(edition)}>
        Save
      </Button>

      {save.isPending && <p role="status">Saving…</p>}

      {save.isSuccess && <p role="status">Reading settings saved.</p>}

      {save.isError && (
        <p role="alert">Could not save reading settings. Try saving again.</p>
      )}
    </section>
  )
}
