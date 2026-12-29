import { Button } from '@scratch-pages/ui'
import type { ComponentProps } from 'react'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { StudyPassageComparison } from '../study-passage-comparison'
import { StudyMemoryMap } from '../study-memory-map'
import { StudyTransitions } from '../study-transitions'
import {
  type StudyPassage,
  describeStudyLocation,
  formatPassage,
  getConfirmedPassages,
  studyPassageKey,
} from '@prototype/src/features/study/study-passages'

export function PassageLink({
  passage,
  inline = false,
  opening,
  openPassage,
}: Pick<ComponentProps<typeof QuestionPassages>, 'opening' | 'openPassage'> & {
  readonly passage: StudyPassage
  readonly inline?: boolean
}) {
  return (
    <Button
      variant={inline ? 'ghost' : 'outline'}
      size={inline ? 'compact' : 'default'}
      className={
        inline
          ? 'min-w-11 font-medium! text-ui-primary! underline underline-offset-4'
          : ''
      }
      aria-label={`Open passage ${formatPassage(passage)}${passage.location ? ` · ${describeStudyLocation(passage.location)}` : ''}`}
      disabled={opening}
      onClick={() => openPassage(passage)}
    >
      <bdi>{formatPassage(passage)}</bdi>

      {!inline && passage.location && (
        <span> · {describeStudyLocation(passage.location)}</span>
      )}
    </Button>
  )
}

export function QuestionPassages({
  accountId,
  detail,
  opening,
  openPassage,
}: {
  readonly accountId: string
  readonly detail: StudyQuestion
  readonly opening: boolean
  readonly openPassage: (passage: StudyPassage) => void
}) {
  return (
    <>
      {Boolean(detail.capture_details?.unlinked_references?.length) && (
        <ul aria-label="Unlinked references" className="grid gap-2">
          {detail.capture_details?.unlinked_references?.map(
            ({ reference, word, message }, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: Supplied references retain their captured order.
              <li key={index}>
                <bdi>{reference}</bdi>
                {word && (
                  <>
                    {' '}
                    · <bdi lang="ar">{word}</bdi>
                  </>
                )}{' '}
                · {message}
              </li>
            ),
          )}
        </ul>
      )}

      {!detail.capture_details?.occurrences &&
        !detail.capture_details?.sequence &&
        Boolean(detail.passages?.length) && (
          <ul aria-label="Confirmed passages">
            {detail.passages?.map((passage) => (
              <li key={studyPassageKey(passage)}>
                <PassageLink
                  passage={passage}
                  opening={opening}
                  openPassage={openPassage}
                />
              </li>
            ))}
          </ul>
        )}

      <StudyPassageComparison
        key={`comparison:${detail.id}`}
        passages={getConfirmedPassages(detail)}
      />

      <StudyMemoryMap
        key={`map:${detail.id}`}
        accountId={accountId}
        question={detail}
        onOpen={openPassage}
      />

      {detail.answer?.trim() && (
        <StudyTransitions
          key={`transitions:${detail.id}`}
          accountId={accountId}
          questionId={detail.id}
        />
      )}
    </>
  )
}
