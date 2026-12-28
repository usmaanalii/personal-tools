import { useState } from 'react'
import { useLibraryFiles } from '../src/app/prototype-layout'
import { useLibrary } from '../src/features/qul/downloads'
import {
  catalogueApi,
  getAvailability,
  getResourceUrl,
  getSources,
} from '../src/features/qul/catalogue'

const endpoints = [
  ['Index', 'index'],
  ['Manifest', 'manifest'],
  ['Starter kits', 'kits'],
  ['Setup', 'setup'],
] as const

export function Sources() {
  const [query, setQuery] = useState('')
  const [language, setLanguage] = useState('')
  const groups = getSources(query, language)
  const files = useLibraryFiles()
  const items = useLibrary(import.meta.env.DEV || Boolean(files))
  const installed = new Set(items?.map((item) => item.id))

  return (
    <>
      <div className="flex gap-2">
        <input
          className="ui-field min-w-0 flex-1"
          type="search"
          placeholder="Search sources"
          aria-label="Search sources"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        <select
          className="ui-field"
          aria-label="Language"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
        >
          <option value="">All</option>

          <option>English</option>

          <option>Arabic</option>
        </select>
      </div>

      <p className="text-sm text-ui-muted">
        {installed.size
          ? 'Tap a word, then Explore → Browse downloads to read installed sources. Titles open QUL.'
          : 'Open a resource on QUL for previews, formats and downloads.'}
      </p>

      {!groups.length && (
        <p role="status">No matching sources. Try another language or title.</p>
      )}

      {groups.map(({ label, matches }) => (
        <details
          key={label + query + language}
          open={Boolean(query.trim() || language)}
          className="border-0 border-t border-solid border-ui-border"
        >
          <summary className="cursor-pointer py-4 font-semibold">
            {label}

            <span className="float-right text-sm text-ui-muted">
              {matches.length}
            </span>
          </summary>

          {matches.map((resource) => (
            <div
              key={resource.id}
              className="border-0 border-t border-solid border-ui-border"
            >
              <a
                className="block pt-3 text-ui-primary underline-offset-4"
                href={getResourceUrl(resource)}
                target="_blank"
                rel="noreferrer"
              >
                <b dir="auto">{resource.name}</b> ↗
                <span className="mt-1 block text-sm text-ui-muted">
                  {[
                    resource.language,
                    resource.granularity,
                    resource.formats.join(', ').toUpperCase(),
                    resource.status !== 'stable' && resource.status,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </a>

              <div className="flex items-center justify-between text-sm">
                <span className="font-bold">
                  {installed.has(resource.id)
                    ? 'Downloaded'
                    : getAvailability(resource)}
                </span>

                <a
                  className="py-3 text-ui-primary"
                  href={`${catalogueApi}/resources/${resource.type}/${resource.toParam}.json`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Catalogue JSON
                </a>
              </div>
            </div>
          ))}
        </details>
      ))}

      <details className="border-0 border-t border-solid border-ui-border">
        <summary className="cursor-pointer py-4 font-semibold">
          Catalogue API
        </summary>

        {endpoints.map(([name, endpoint]) => (
          <a
            key={endpoint}
            href={`${catalogueApi}/${endpoint}.json`}
            className="block py-3 text-ui-primary"
            target="_blank"
            rel="noreferrer"
          >
            {name}
          </a>
        ))}
      </details>
    </>
  )
}
