import {
  tafsirs,
  englishWorks,
  studyTools,
} from '@scratch-pages/api-contracts/quran-explorer'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@scratch-pages/ui'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { createReaderClient } from '../src/features/quran/reader-client'

const groups = {
  Tafsir: tafsirs,
  'English translations and notes': englishWorks,
  'More sources': { ...studyTools, reflections: 'Reflections' },
}

export function Study({
  ayah,
  tab,
  active,
  onSelect,
  view,
  open,
}: {
  readonly view: string
  readonly open: (key: string) => void
  readonly ayah: string
  readonly tab: string
  readonly active: boolean
  readonly onSelect: (view: string) => void
}) {
  const client = useAccountQueryClient()
  const restricted = active && view === 'reflections'
  const enabled = active && !restricted
  const result = useQuery(
    {
      queryKey: ['study', ayah, view],
      gcTime: view === 'related' ? Infinity : 0,
      staleTime: view === 'related' ? Infinity : 0,
      enabled,
      queryFn: ({ signal }) =>
        createReaderClient(getSupabaseConfig()).getStudy(
          { ayah, view },
          signal,
        ),
    },
    client,
  )
  const data = active ? result.data : undefined
  const inspect = tab === 'API'

  if (tab === 'Sources' || (inspect && !active)) return null

  return (
    <section aria-label="Study" className="my-3 min-w-0 wrap-anywhere">
      {!inspect && (
        <select
          className="ui-field w-full min-h-11"
          aria-label="Study source"
          value={active ? view : ''}
          onChange={(event) => {
            onSelect(event.target.value)
          }}
        >
          <option value="" disabled={!active}>
            {active
              ? 'Back to aayah tools'
              : 'Study · Tafsir, translations and more'}
          </option>

          {Object.entries(groups).map(([label, works]) => (
            <optgroup key={label} label={label}>
              {Object.entries(works).map(([id, name]) => (
                <option key={id} value={id} dir="auto">
                  {name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      )}

      {restricted && (
        <div className="text-sm">
          <p>
            Quran Reflect requires additional access. The production check for
            public English and Arabic posts returned 403 Forbidden on 28
            December 2026.
          </p>

          <code>GET /quran-reflect/v1/posts/feed</code>
        </div>
      )}

      {enabled && result.isPending && (
        <p role="status">Loading study for {ayah}…</p>
      )}

      {enabled && result.isError && (
        <div>
          <p role="alert">Study unavailable for {ayah}.</p>

          <Button onClick={() => void result.refetch()}>Retry study</Button>
        </div>
      )}

      {data && (
        <>
          <details open={inspect} className="text-sm">
            <summary className="cursor-pointer py-3 focus-visible:outline-ui-focus">
              API response · 200 OK
            </summary>

            <code>GET /content/api/v4/{data.path}</code>

            {data.items
              .flatMap((item) => item.notes ?? [])
              .map((note) => (
                <code className="block" key={note.id}>
                  GET /content/api/v4/foot_notes/{note.id}
                </code>
              ))}

            <p>Quran Foundation · {data.environment} · Selected fields</p>

            <figure className="m-0" aria-label="Study response">
              <pre className="whitespace-pre-wrap wrap-anywhere rounded-ui-control bg-ui-background p-3">
                {JSON.stringify(data, null, 2)}
              </pre>
            </figure>
          </details>

          {view === 'media' && (
            <p className="text-sm">
              Media catalogue · No video verified for {ayah}.
            </p>
          )}

          {data.items.length === 0 && (
            <p role="status">No verified results for {ayah}.</p>
          )}

          {!inspect &&
            data.items.map((item) => (
              <article
                key={item.id}
                className="border-0 border-t border-solid border-ui-border py-3"
              >
                <small className="text-ui-muted">ID {item.id}</small>

                {item.from && (
                  <span className="ml-2 text-sm font-medium">
                    {item.from === item.to
                      ? item.from
                      : `${item.from}–${item.to}`}
                  </span>
                )}

                <h2 className="my-2 text-base text-ui-primary" dir="auto">
                  {item.title}
                </h2>

                <p
                  lang={item.lang}
                  dir={item.lang === 'ar' ? 'rtl' : 'ltr'}
                  className="my-2 whitespace-pre-line leading-loose lang-[ar]:text-xl"
                >
                  {item.text}
                </p>

                {view === 'related' && (
                  <div className="flex flex-wrap gap-2">
                    {Array.from(new Set([item.from, item.to])).map(
                      (key) =>
                        key && (
                          <Button
                            key={key}
                            variant="outline"
                            onClick={() => open(key)}
                          >
                            Open {key}
                          </Button>
                        ),
                    )}
                  </div>
                )}

                {item.notes?.length === 0 && (
                  <small>No footnotes for this aayah.</small>
                )}

                {item.notes?.map((note, index) => (
                  <div
                    key={note.id}
                    className="my-2 rounded-ui-control bg-ui-background p-3 text-sm"
                  >
                    <strong>
                      Footnote {index + 1} · ID {note.id}
                    </strong>

                    <p className="my-1 leading-relaxed">
                      {note.text ?? 'Footnote unavailable.'}
                    </p>
                  </div>
                ))}
              </article>
            ))}
        </>
      )}
    </section>
  )
}
