import { type QueryClient, useQuery } from '@tanstack/react-query'
import { Button } from '@scratch-pages/ui'
import { createContext, useContext, useEffect, type ReactNode } from 'react'
import {
  defaultQulEdition,
  type MushafSource,
} from '../features/mushaf/mushaf-source'
import type { ReaderAuth } from './reader-account'
import type { ReadingLayout } from '../features/mushaf/reading-layout'
import { useAccountQueryClient } from './use-account-query-client'
import type { StudyDefaults } from '../features/quran/study-works'

export const ReadingEdition =
  createContext<MushafSource['edition']>(defaultQulEdition)

export const ReadingDefaults = createContext<{
  readonly layout: ReadingLayout
  readonly accountId?: string
  readonly sources?: StudyDefaults | undefined
}>({ layout: 'strict' })

export function useReadingEdition() {
  return useContext(ReadingEdition)
}

export type ReadingAccount = {
  readonly accountId: string
  readonly reading: NonNullable<ReaderAuth['reading']>
}

export const ReadingAccountContext = createContext<ReadingAccount | undefined>(
  undefined,
)

export function useReadingAccount(account: ReadingAccount) {
  return useReadingQuery(account, useAccountQueryClient())
}

export function useReadingQuery(
  { accountId, reading }: ReadingAccount,
  client: QueryClient,
) {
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
    <ReadingEdition key={settings.data.edition} value={settings.data.edition}>
      <ReadingDefaults
        value={{
          layout: settings.data.layout,
          accountId: account.accountId,
          sources: settings.data.sources,
        }}
      >
        {children}
      </ReadingDefaults>
    </ReadingEdition>
  )
}
