import { type ComponentType, type ReactNode, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@scratch-pages/ui'
import { StudyOptions, StudySelect } from './study-select'
import { studyWorks, type StudyDefaults } from './study-works'
import { useAccountQueryClient } from '../../app/use-account-query-client'
import { getStudy } from './quran-api'
import { EntryExpansion, getEntryPreview } from './entry-expansion'

export function AayahSources({
  ayah,
  sources,
}: {
  readonly ayah: string
  readonly sources?: StudyDefaults | undefined
}) {
  return (
    <>
      <p className="mt-0 text-ui-muted">Aayah {ayah} · Quran Foundation</p>

      <Source
        label="Translation"
        kind="translation"
        ayah={ayah}
        initial={sources?.translation ?? ''}
      />

      <Source
        label="Tafsir"
        kind="tafsir"
        ayah={ayah}
        initial={sources?.tafsir ?? ''}
      />
    </>
  )
}

function Source({
  label,
  ayah,
  kind,
  initial,
}: {
  readonly label: 'Translation' | 'Tafsir'
  readonly ayah: string
  readonly kind: keyof typeof studyWorks
  readonly initial: string
}) {
  const [views, setViews] = useState(initial ? [initial] : [])
  const slots = views.length ? views : ['']

  return (
    <section aria-label={label} className="mb-4 grid gap-2 wrap-anywhere">
      {slots.map((view, index) => {
        const name = index === 0 ? label : `${label} ${index + 1}`

        return (
          <div key={name} className="min-w-0">
            <StudySelect
              kind={kind}
              label={name}
              value={view}
              exclude={views.filter((id) => id !== view)}
              onChange={(value) =>
                setViews(
                  slots.map((id) => (id === view ? value : id)).filter(Boolean),
                )
              }
            />

            {view && (
              <StudyText
                key={`${ayah}:${view}`}
                view={view}
                ayah={ayah}
                label={name}
                commentary={kind === 'tafsir'}
              />
            )}
          </div>
        )
      })}

      {views.length > 0 && views.length < studyWorks[kind].length && (
        <select
          aria-label={`Add ${kind}`}
          className="min-h-11 w-fit max-w-full cursor-pointer rounded-sm border-0 bg-transparent font-semibold text-ui-primary focus-visible:outline-2 focus-visible:outline-ui-focus"
          value=""
          onChange={(event) => setViews([...views, event.currentTarget.value])}
        >
          <option value="" disabled>
            Add {kind}
          </option>

          <StudyOptions kind={kind} exclude={views} />
        </select>
      )}
    </section>
  )
}

export type StudyEntryProps = {
  readonly title: string
  readonly children: ReactNode
}

function StudyArticle({ title, children }: StudyEntryProps) {
  return (
    <article className="mt-3">
      <h2 dir="auto" className="my-1 text-base font-semibold">
        {title}
      </h2>

      {children}
    </article>
  )
}

export function StudyText({
  Entry = StudyArticle,
  view,
  ayah,
  label,
  commentary,
}: {
  readonly Entry?: ComponentType<StudyEntryProps>
  readonly view: string
  readonly ayah: string
  readonly label: string
  readonly commentary: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const client = useAccountQueryClient()
  const result = useQuery(
    {
      queryKey: ['study', ayah, view],
      queryFn: ({ signal }) => getStudy({ ayah, view }, signal),
    },
    client,
  )

  return (
    <>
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

      {result.data?.items.map((item) => {
        const preview = commentary ? getEntryPreview(item.text) : item.text
        const notes = item.notes ?? []
        const noteText = notes.map((note) => note.text).join(' ')

        return (
          <Entry key={item.id} title={item.title}>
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
              {expanded ? item.text : preview}
            </p>

            {preview !== item.text && (
              <EntryExpansion
                expanded={expanded}
                onChange={setExpanded}
                identity={item.title}
              />
            )}

            {notes.length > 0 && (
              <details open={getEntryPreview(noteText) === noteText}>
                <summary className="min-h-11 cursor-pointer py-3 font-semibold text-ui-primary focus-visible:outline-2 focus-visible:outline-ui-focus">
                  Footnotes ({notes.length})
                </summary>

                <ol className="my-1 ps-5 text-ui-muted">
                  {notes.map((note) => (
                    <li key={note.id} dir="auto" className="mb-2">
                      {note.text ?? 'Footnote unavailable.'}
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </Entry>
        )
      })}
    </>
  )
}
