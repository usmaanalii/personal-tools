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
import {
  layoutSchema,
  layoutNames,
  type ReadingLayout,
} from '../features/mushaf/reading-layout'
import { useAccountQueryClient } from './use-account-query-client'
import { StudySelect } from '../features/quran/study-select'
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

type ReadingAccount = {
  readonly accountId: string
  readonly reading: NonNullable<ReaderAuth['reading']>
}

export const ReadingAccountContext = createContext<ReadingAccount | undefined>(
  undefined,
)

export function useReadingAccount({ accountId, reading }: ReadingAccount) {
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

export function ReadingSettings(account: ReadingAccount) {
  const settings = useReadingAccount(account)
  const client = useAccountQueryClient()
  const [draft, setDraft] = useState<MushafSource['edition']>()
  const [layoutDraft, setLayoutDraft] = useState<ReadingLayout>()
  const [sourcesDraft, setSourcesDraft] = useState<StudyDefaults>()
  const save = useMutation(
    {
      mutationFn: ({
        edition,
        layout,
        sources,
      }: Awaited<ReturnType<ReadingAccount['reading']['load']>>) =>
        account.reading.save(account.accountId, edition, layout, sources),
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

  const edition = draft ?? settings.data.edition
  const layout = layoutDraft ?? settings.data.layout
  const sources = sourcesDraft ?? settings.data.sources

  function setSource(kind: keyof StudyDefaults, value: string) {
    setSourcesDraft({ ...sources, [kind]: value || undefined })
    save.reset()
  }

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

      <fieldset disabled={save.isPending} className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-2 p-0 text-lg font-bold">
          Default reading layout
        </legend>

        <div className="overflow-hidden rounded-ui-control border border-ui-border">
          {layoutSchema.options.map((option) => (
            <label
              key={option}
              className="flex cursor-pointer items-center gap-3 p-3 has-checked:bg-ui-primary/5 last:border-t last:border-ui-border"
            >
              <input
                type="radio"
                name="reading-layout"
                className="m-0 size-5 shrink-0 accent-ui-primary"
                aria-label={layoutNames[option]}
                aria-describedby={option}
                checked={layout === option}
                onChange={() => {
                  setLayoutDraft(option)
                  save.reset()
                }}
              />

              <span>
                <strong>{layoutNames[option]}</strong>

                <span className="block text-sm text-ui-muted" id={option}>
                  {option === 'strict'
                    ? 'Keep printed lines and word positions.'
                    : 'Wrap words as text size changes.'}
                </span>
              </span>
            </label>
          ))}
        </div>

        <p className="mt-2 mb-1 text-sm text-ui-muted">
          Applies to supported readers.
        </p>
      </fieldset>

      <fieldset
        disabled={save.isPending}
        className="m-0 grid min-w-0 gap-3 border-0 p-0"
      >
        <legend className="mb-2 text-lg font-bold">
          Translation and tafsir
        </legend>

        <p className="m-0 text-sm text-ui-muted">
          Applies to Mushaf Reader and Quran Word Sources.
        </p>

        <StudySelect
          label="Default translation"
          kind="translation"
          value={sources?.translation ?? ''}
          onChange={(value) => setSource('translation', value)}
        />

        <StudySelect
          label="Default tafsir"
          kind="tafsir"
          value={sources?.tafsir ?? ''}
          onChange={(value) => setSource('tafsir', value)}
        />
      </fieldset>

      <Button
        disabled={save.isPending}
        onClick={() =>
          save.mutate({ edition, layout, ...(sources && { sources }) })
        }
      >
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
