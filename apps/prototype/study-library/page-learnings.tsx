import { studyLinksClassName } from './study-styles'
import { useState } from 'react'
import { StudyButton } from './study-button'
import type { StudyEntry } from './study-fixtures'

export const conceptNames = {
  modern: 'Modern Minimal',
  classical: 'Classical Study',
  connected: 'Connected Knowledge',
}

export type StudyConcept = keyof typeof conceptNames

export function PageLearnings({
  concept,
  entries,
  hidden,
  onOpen,
}: {
  readonly concept: StudyConcept
  readonly entries: readonly StudyEntry[]
  readonly hidden: boolean
  readonly onOpen: (entry: StudyEntry, button: HTMLButtonElement) => void
}) {
  const [listOpen, setListOpen] = useState(false)
  const onDemand = concept === 'modern'
  const marginNotes = concept === 'classical'

  return (
    <aside
      hidden={hidden}
      className="grid w-full justify-items-start gap-2 classical:relative classical:self-stretch connected:row-start-1 connected:box-border connected:rounded-study-panel connected:border connected:border-solid connected:border-study-rule connected:bg-study-paper connected:p-3 md:connected:col-start-2"
      aria-label="Page learnings"
    >
      {concept === 'connected' && <h3>Linked to this page</h3>}
      {marginNotes && <h3 className="sr-only">Margin notes</h3>}
      {onDemand && (
        <StudyButton
          variant="outline"
          aria-expanded={listOpen}
          onClick={() => setListOpen(!listOpen)}
        >
          Learnings on this page
        </StudyButton>
      )}
      {(!onDemand || listOpen) && (
        <ul
          className={`${studyLinksClassName} classical:relative classical:top-[31%] classical:self-start classical:content-start classical:[&_button]:w-13 classical:[&_button]:text-[0.78rem] classical:[&_button]:px-1 classical:[&_bdi]:sr-only`}
        >
          {entries.map((entry) => (
            <li key={entry.id}>
              <StudyButton
                variant="outline"
                onClick={(event) => onOpen(entry, event.currentTarget)}
              >
                {marginNotes && (
                  <span>
                    {entry.occurrence?.line
                      ? `Line ${entry.occurrence.line}`
                      : 'Note'}
                  </span>
                )}
                <bdi lang="ar" dir="auto">
                  {entry.title}
                </bdi>
              </StudyButton>
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
