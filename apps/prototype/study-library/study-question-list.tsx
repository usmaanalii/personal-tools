import { Button, Input } from '@scratch-pages/ui'
import { type Ref, useRef, useState } from 'react'
import {
  type PrivateQuestion,
  studyPath,
  topicLength,
} from './private-questions'

export function StudyQuestionList({
  questions,
  library,
  failed,
  headingRef,
  onOpen,
}: {
  readonly questions: readonly PrivateQuestion[] | undefined
  readonly library: boolean
  readonly failed: boolean
  readonly headingRef: Ref<HTMLHeadingElement>
  readonly onOpen: (
    question: PrivateQuestion,
    trigger: HTMLAnchorElement,
  ) => void
}) {
  const [favouritesOnly, setFavouritesOnly] = useState(false)
  const [unansweredOnly, setUnansweredOnly] = useState(false)
  const [topic, setTopic] = useState('')
  const topicInput = useRef<HTMLInputElement>(null)
  const normalisedTopic = topic.trim().toLowerCase()
  const hasFilters = Boolean(topic || favouritesOnly || unansweredOnly)
  const rows = questions?.filter(
    (question) =>
      (!favouritesOnly || question.favourite) &&
      (!unansweredOnly || !question.answer) &&
      (!normalisedTopic ||
        question.topics?.some(
          (label) => label.toLowerCase() === normalisedTopic,
        )),
  )

  return (
    <section aria-labelledby="study-page-notes">
      <h2
        id="study-page-notes"
        ref={headingRef}
        tabIndex={-1}
        className="font-ui-heading text-xl font-bold"
      >
        {library ? 'Saved questions' : 'Page notes'}
      </h2>
      {failed && <p role="alert">Could not load your questions.</p>}
      {!failed && !questions && <p role="status">Loading your questions…</p>}
      {library && questions && (
        <div className="mb-4 grid gap-2">
          <label htmlFor="study-filter-topic">Filter by topic</label>
          <Input
            id="study-filter-topic"
            ref={topicInput}
            value={topic}
            dir="auto"
            maxLength={topicLength}
            onChange={(event) => setTopic(event.currentTarget.value)}
          />
          <div className="flex flex-wrap gap-x-4">
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={favouritesOnly}
                onChange={(event) =>
                  setFavouritesOnly(event.currentTarget.checked)
                }
              />
              Favourites only
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={unansweredOnly}
                onChange={(event) =>
                  setUnansweredOnly(event.currentTarget.checked)
                }
              />
              Unanswered only
            </label>
          </div>
          {hasFilters && (
            <Button
              className="justify-self-start"
              variant="outline"
              onClick={() => {
                setTopic('')
                setFavouritesOnly(false)
                setUnansweredOnly(false)
                topicInput.current?.focus()
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      )}
      {rows?.length === 0 && (
        <p role="status">
          {hasFilters
            ? 'No questions match these filters.'
            : library
              ? 'No saved questions yet.'
              : 'No questions on this page yet.'}
        </p>
      )}
      {Boolean(rows?.length) && (
        <ul className="m-0 list-none divide-y divide-ui-border p-0">
          {rows?.map((question) => (
            <li key={question.id}>
              <a
                className="inline-block min-h-11 max-w-full wrap-anywhere py-2 text-ui-primary underline"
                href={`${studyPath}?question=${question.id}`}
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.altKey ||
                    event.shiftKey
                  )
                    return

                  event.preventDefault()
                  onOpen(question, event.currentTarget)
                }}
              >
                <bdi>{question.display_title ?? question.question}</bdi>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
