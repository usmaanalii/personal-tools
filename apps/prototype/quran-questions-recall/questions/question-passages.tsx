import { PassageLink } from '../reference-button'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import {
  type StudyPassage,
  studyPassageKey,
} from '@prototype/src/features/study/study-passages'

export function QuestionPassages({
  detail,
  opening,
  openPassage,
}: {
  readonly detail: StudyQuestion
  readonly opening: boolean
  readonly openPassage: (passage: StudyPassage) => void
}) {
  const primary =
    detail.surah && detail.aayah ? `${detail.surah}:${detail.aayah}` : undefined
  const hasPrimaryLink = detail.passages?.some(
    ({ surah, start, end }) =>
      surah === detail.surah && start === detail.aayah && end === start,
  )

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-2">
      {!hasPrimaryLink && (primary || !detail.passages?.length) && (
        <bdi className="text-sm font-semibold text-ui-primary">
          {primary ?? 'Unlinked'}
        </bdi>
      )}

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
            className="m-0 flex min-w-0 list-none flex-wrap justify-end gap-x-2 p-0"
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
    </div>
  )
}
