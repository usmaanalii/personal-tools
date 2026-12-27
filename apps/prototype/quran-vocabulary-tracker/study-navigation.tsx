import { Icon } from '@scratch-pages/ui'
import type { ReactNode } from 'react'
import { vocabularyLibraryPath, vocabularyReaderPath } from './paths'

const destinations = [
  { title: 'Read', icon: 'read' },
  { title: 'Find', icon: 'search' },
  { title: 'Vocabulary', icon: 'library' },
] as const

type Destination = (typeof destinations)[number]['title']

export function StudyHeader({ children }: { readonly children: ReactNode }) {
  return (
    <header className="flex min-h-13 shrink-0 flex-wrap items-center justify-between gap-x-3 border-b border-ui-border px-4 pt-[env(safe-area-inset-top)]">
      <span className="flex items-center gap-2 font-semibold">
        <Icon name="read" />
        Quran Vocabulary Tracker
      </span>

      {children}
    </header>
  )
}

export function StudyNavigation({
  current,
  onRead,
  showVocabulary = true,
}: {
  readonly current: 'Find' | 'Vocabulary'
  readonly onRead?: () => void
  readonly showVocabulary?: boolean
}) {
  return (
    <nav
      aria-label="Study destinations"
      className="flex shrink-0 justify-around border-t border-ui-border bg-[#f8faf5] pb-[env(safe-area-inset-bottom)]"
    >
      {destinations
        .filter(({ title }) => showVocabulary || title !== 'Vocabulary')
        .map(({ title, icon }) => {
          const active = title === current
          const className =
            'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 border-0 bg-transparent px-1 text-center text-xs font-semibold text-inherit no-underline focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ui-focus'
          const label = (
            <>
              <span
                className={active ? 'rounded-md bg-[#d9ed9e] p-1.5' : 'p-1.5'}
              >
                <Icon name={icon} />
              </span>

              {title}
            </>
          )

          if (active)
            return (
              <span key={title} className={className} aria-current="page">
                {label}
              </span>
            )

          if (title === 'Read' && onRead) {
            return (
              <button
                key={title}
                className={className}
                type="button"
                onClick={onRead}
              >
                {label}
              </button>
            )
          }

          return (
            <a key={title} className={className} href={getDestination(title)}>
              {label}
            </a>
          )
        })}
    </nav>
  )
}

function getDestination(title: Destination) {
  if (title === 'Vocabulary') return vocabularyLibraryPath
  if (title === 'Find') return `${vocabularyReaderPath}?find=1`

  return vocabularyReaderPath
}
