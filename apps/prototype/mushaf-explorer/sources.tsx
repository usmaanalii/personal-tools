import { useQuery } from '@tanstack/react-query'
import { Button, Input } from '@scratch-pages/ui'
import { useRef, useState } from 'react'
import { z } from 'zod'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { readableArabic } from '../src/features/mushaf/mushaf-source'

const records = z.array(
  z.object({
    group: z.string(),
    language: z.enum(['Arabic', 'English']),
    id: z.number().int().positive(),
    name: z.string().trim().min(1),
    detail: z.string().optional(),
  }),
)

async function getSources(signal: AbortSignal) {
  const url = new URL(
    `${import.meta.env.BASE_URL}mushaf-explorer/sources.json`,
    location.origin,
  )
  const response = await fetch(url, { signal, cache: 'no-store' })

  if (!response.ok) throw new Error('Resource catalogue unavailable')

  return records.parse(await response.json())
}

export function Sources() {
  const client = useAccountQueryClient()
  const [language, setLanguage] = useState('')
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const result = useQuery(
    {
      queryKey: ['foundation', 'sources'],
      queryFn: ({ signal }) => getSources(signal),
    },
    client,
  )

  if (result.isPending) return <p role="status">Loading sources…</p>
  if (result.isError)
    return (
      <div>
        <p role="alert">
          Could not load sources. Check that the local Foundation preview is
          running.
        </p>

        <Button onClick={() => void result.refetch()}>Retry sources</Button>
      </div>
    )

  const term = query.trim().toLowerCase()
  const matches = result.data.filter(
    (row) =>
      (!language || row.language === language) &&
      [row.group, row.name, row.detail, String(row.id)].some((value) =>
        value?.toLowerCase().includes(term),
      ),
  )
  const groups = Object.groupBy(matches, (row) => row.group)
  const unit = matches.length === 1 ? 'listing' : 'listings'

  function reset() {
    setQuery('')
    setLanguage('')
    search.current?.focus()
  }

  return (
    <section aria-label="Production sources">
      <div className="flex items-center justify-between">
        <h2 className="text-lg">Quran Foundation</h2>

        {(query || language) && (
          <Button variant="outline" size="compact" onClick={reset}>
            Reset
          </Button>
        )}
      </div>

      <Input
        ref={search}
        type="search"
        dir="auto"
        aria-label="Search sources"
        placeholder="Search sources by name or ID"
        className="mb-2"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      <select
        className="ui-field w-full"
        aria-label="Language"
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
      >
        <option value="">Arabic and English</option>

        <option>Arabic</option>

        <option>English</option>
      </select>

      <p role="status" className="text-sm text-ui-muted">
        {matches.length
          ? `${matches.length} production ${unit}. Coverage varies by passage.`
          : 'No matching sources'}
      </p>

      {Object.entries(groups).map(([group, rows]) => (
        <section key={group}>
          <h3 className="mb-1 mt-5 text-base text-ui-primary">{group}</h3>

          {rows?.map((row) => (
            <div
              key={row.id}
              className="grid gap-1 border-0 border-b border-solid border-ui-border py-3"
            >
              <bdi
                dir="auto"
                lang={readableArabic.test(row.name) ? 'ar' : 'en'}
              >
                {row.name}
              </bdi>

              <small className="text-ui-muted">
                {row.language} · ID {row.id}
                {row.detail && ` · ${row.detail}`}
              </small>
            </div>
          ))}
        </section>
      ))}
    </section>
  )
}
