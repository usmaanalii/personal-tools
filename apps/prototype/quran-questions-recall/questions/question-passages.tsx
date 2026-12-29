import { PassageLink } from '../reference-button'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { StudyPassageComparison } from '../study-passage-comparison'
import { StudyMemoryMap } from '../study-memory-map'
import { StudyTransitions } from '../study-transitions'
import {
  type StudyPassage,
  getConfirmedPassages,
  studyPassageKey,
} from '@prototype/src/features/study/study-passages'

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
          <ul
            aria-label="Confirmed passages"
            className="m-0 flex list-none flex-wrap gap-x-4 p-0"
          >
            {detail.passages?.map((passage) => (
              <li key={studyPassageKey(passage)}>
                <PassageLink
                  action="Open passage"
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
