import { useRef, useState } from 'react'
import { Button, Input } from '@scratch-pages/ui'
import operations from './operations.json'

const families = [...new Set(operations.map((row) => row.family))]
const accessLabels = [
  ...new Set(operations.map((row) => row.access.split(' · ')[0])),
]

export function Catalogue({
  initialQuery,
  aayah,
}: {
  readonly initialQuery: string
  readonly aayah: string | undefined
}) {
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState(initialQuery)
  const [family, setFamily] = useState('')
  const [access, setAccess] = useState('')
  const term = query.trim().toLowerCase()
  const matches = operations.filter(
    (row) =>
      (!family || row.family === family) &&
      row.access.startsWith(access) &&
      [row.group, row.id, row.path, row.parameters, row.method].some((value) =>
        value.toLowerCase().includes(term),
      ),
  )
  const groups = Object.groupBy(matches, (operation) => operation.group)

  function reset() {
    setFamily('')
    setAccess('')
    setQuery('')
    search.current?.focus()
  }

  return (
    <section aria-label="API catalogue">
      <div className="flex items-center justify-between">
        <h2 aria-live="polite" className="text-xl font-semibold">
          {matches.length} {matches.length === 1 ? 'operation' : 'operations'}
        </h2>

        {(query || family || access) && (
          <Button variant="outline" onClick={reset}>
            Reset
          </Button>
        )}
      </div>

      <Input
        ref={search}
        type="search"
        aria-label="Search APIs"
        placeholder="Search APIs, paths or parameters"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      <div className="mt-2 grid grid-cols-2 gap-2">
        <select
          className="ui-field min-w-0"
          aria-label="API family"
          value={family}
          onChange={(event) => setFamily(event.target.value)}
        >
          <option value="">All families</option>

          {families.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>

        <select
          className="ui-field min-w-0"
          aria-label="Access"
          value={access}
          onChange={(event) => setAccess(event.target.value)}
        >
          <option value="">All access</option>

          {accessLabels.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>

      <p className="text-sm text-ui-muted">
        Reference only. No requests are sent.
      </p>

      {!matches.length && <p>No matching operations</p>}

      {Object.entries(groups).map(([name, rows]) => (
        <details
          key={name}
          open={Boolean(term) || matches.length === 1}
          className="border-0 border-b border-solid border-ui-border"
        >
          <summary className="cursor-pointer py-3 font-medium focus-visible:outline-ui-focus">
            <span>{name}</span>

            <span className="float-right text-ui-muted">{rows?.length}</span>
          </summary>

          {rows?.map((row) => (
            <details
              key={row.method + row.path}
              open={matches.length === 1}
              aria-label={`${row.method} ${row.path}`}
              className="wrap-anywhere pb-2 text-sm"
            >
              <summary className="cursor-pointer py-3 focus-visible:outline-ui-focus">
                <strong className="mr-2 text-ui-primary">{row.method}</strong>

                <code>
                  {aayah
                    ? row.path.replace(/\{(?:ayah|verse)_key\}/g, aayah)
                    : row.path}
                </code>
              </summary>

              <div className="grid gap-2 rounded-ui-control bg-ui-background p-3">
                <span>{row.family}</span>

                <strong>{row.access}</strong>

                <code>{row.id}</code>

                {row.parameters && (
                  <span>Parameters (* required) · {row.parameters}</span>
                )}

                <span>Responses · {row.responses}</span>

                {row.prelive && <span>Pre-live definition differs</span>}
              </div>
            </details>
          ))}
        </details>
      ))}
    </section>
  )
}
