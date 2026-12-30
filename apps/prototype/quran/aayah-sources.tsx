import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@scratch-pages/ui'
import {
  englishWorks,
  tafsirs,
} from '@scratch-pages/api-contracts/quran-explorer'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { getStudy } from '../src/features/quran/quran-api'

const translations = Object.entries(englishWorks).filter(
  ([, name]) => name !== 'Transliteration',
)

export function AayahSources({ ayah }: { readonly ayah: string }) {
  return (
    <details className="border-b border-ui-border text-sm">
      <summary className="cursor-pointer py-3 font-semibold text-ui-primary focus-visible:outline-2 focus-visible:outline-ui-focus">
        Translations and tafsir
      </summary>

      <p className="mt-0 text-ui-muted">Aayah {ayah} · Quran Foundation</p>

      <Source label="Translation" ayah={ayah} works={translations} />

      <Source label="Tafsir" ayah={ayah} works={Object.entries(tafsirs)} />
    </details>
  )
}

function Source({
  label,
  ayah,
  works,
}: {
  readonly label: 'Translation' | 'Tafsir'
  readonly ayah: string
  readonly works: typeof translations
}) {
  const [view, setView] = useState('')
  const client = useAccountQueryClient()
  const result = useQuery(
    {
      queryKey: ['study', ayah, view],
      enabled: Boolean(view),
      queryFn: ({ signal }) => getStudy({ ayah, view }, signal),
    },
    client,
  )

  return (
    <section aria-label={label} className="mb-4 wrap-anywhere">
      <label className="grid gap-1 font-semibold">
        {label}

        <select
          className="ui-field w-full min-h-11 font-normal"
          value={view}
          onChange={(event) => setView(event.target.value)}
        >
          <option value="">Choose a source</option>

          {works.map(([id, name]) => (
            <option
              key={id}
              value={id}
              dir="auto"
              lang={/\p{Script=Arabic}/u.test(name) ? 'ar' : 'en'}
            >
              {name}
            </option>
          ))}
        </select>
      </label>

      {result.isLoading && <p role="status">Loading {label.toLowerCase()}…</p>}

      {result.data?.items.length === 0 && (
        <p role="status">
          No {label.toLowerCase()} for {ayah} in this source.
        </p>
      )}

      {result.isError && (
        <div role="alert">
          {label} unavailable for {ayah}.
          <Button
            variant="ghost"
            icon="retry"
            onClick={() => void result.refetch()}
          >
            Retry {label.toLowerCase()}
          </Button>
        </div>
      )}

      {result.data?.items.map((item) => (
        <article key={item.id} className="mt-3">
          <h2 dir="auto" className="my-1 text-base font-semibold">
            {item.title}
          </h2>

          {item.from && (
            <span className="text-ui-muted">
              {item.to && item.to !== item.from
                ? `${item.from}–${item.to}`
                : item.from}
            </span>
          )}

          <p
            lang={item.lang}
            dir={item.lang === 'ar' ? 'rtl' : 'ltr'}
            className="my-2 whitespace-pre-line text-base leading-loose lang-[ar]:text-xl"
          >
            {item.text}
          </p>

          {item.notes?.map((note, index) => (
            <aside key={note.id} className="mt-2 text-ui-muted">
              <strong>Footnote {index + 1}</strong>

              <p className="my-1">{note.text ?? 'Footnote unavailable.'}</p>
            </aside>
          ))}
        </article>
      ))}
    </section>
  )
}
