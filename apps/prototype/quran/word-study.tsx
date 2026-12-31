import { useContext } from 'react'
import {
  ReadingAccountContext,
  useReadingAccount,
} from '../src/app/reading-settings'
import { AayahSources } from '../src/features/quran/aayah-sources'
import type { StudyDefaults } from '../src/features/quran/study-works'

export function WordStudy({ ayah }: { readonly ayah: string }) {
  const account = useContext(ReadingAccountContext)

  if (!account) return <Sources ayah={ayah} />

  return (
    <AccountSources key={account.accountId} account={account} ayah={ayah} />
  )
}

function AccountSources({
  account,
  ayah,
}: {
  readonly account: Parameters<typeof useReadingAccount>[0]
  readonly ayah: string
}) {
  const settings = useReadingAccount(account)

  if (settings.isPending) return <p role="status">Loading sources…</p>

  const sources = settings.data?.sources

  return (
    <Sources
      key={`${sources?.translation}:${sources?.tafsir}`}
      ayah={ayah}
      sources={sources}
      sourcesUnavailable={settings.isError}
    />
  )
}

function Sources({
  ayah,
  sources,
  sourcesUnavailable,
}: {
  readonly ayah: string
  readonly sources?: StudyDefaults | undefined
  readonly sourcesUnavailable?: boolean
}) {
  return (
    <details
      open={Boolean(
        sourcesUnavailable || sources?.translation || sources?.tafsir,
      )}
      className="border-b border-ui-border text-sm"
    >
      <summary className="cursor-pointer py-3 font-semibold text-ui-primary focus-visible:outline-2 focus-visible:outline-ui-focus">
        Translations and tafsir
      </summary>

      {sourcesUnavailable && (
        <p role="alert">
          Could not load your default translation and tafsir. Choose sources
          below.
        </p>
      )}

      <AayahSources ayah={ayah} sources={sources} />
    </details>
  )
}
