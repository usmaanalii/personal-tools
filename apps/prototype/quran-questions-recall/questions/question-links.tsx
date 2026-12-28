import {
  type StudyQuestion,
  studyPath,
} from '@prototype/src/features/study/study-question-client'

export function QuestionLinks({
  detail,
  questions,
}: {
  readonly detail: StudyQuestion
  readonly questions: readonly StudyQuestion[] | undefined
}) {
  const parent = detail.parent_id
    ? questions?.find(({ id }) => id === detail.parent_id)
    : undefined
  const followUps = questions?.filter(
    ({ parent_id }) => parent_id === detail.id,
  )

  return (
    <>
      {parent && (
        <p>
          Parent question{' '}
          <a
            className="inline-block min-h-11 wrap-anywhere py-2 text-ui-primary underline"
            href={`${studyPath}?question=${parent.id}`}
          >
            <bdi>{parent.display_title ?? parent.question}</bdi>
          </a>
        </p>
      )}

      {Boolean(followUps?.length) && (
        <ul aria-label="Follow-up questions">
          {followUps?.map((child) => (
            <li key={child.id}>
              <a
                className="inline-block min-h-11 wrap-anywhere py-2 text-ui-primary underline"
                href={`${studyPath}?question=${child.id}`}
              >
                <bdi>{child.display_title ?? child.question}</bdi>
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
