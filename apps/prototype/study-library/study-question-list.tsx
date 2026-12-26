import { Button, Input } from '@scratch-pages/ui'
import { type Ref, useId, useRef, useState } from 'react'
import { surahNames } from '../src/features/mushaf/surah-names'
import {
  type StudyQuestion,
  studyPath,
  topicLength,
} from './study-question-client'
import { formatPassage, getConfirmedPassages } from './study-passages'
import { rankQuestion, normalizeStudySearch } from './study-search'

export function StudyQuestionList({
  questions,
  library,
  failed,
  headingRef,
  onOpen,
  getLocation,
}: {
  readonly questions: readonly StudyQuestion[] | undefined
  readonly library: boolean
  readonly failed: boolean
  readonly headingRef: Ref<HTMLHeadingElement>
  readonly onOpen: (question: StudyQuestion, trigger: HTMLAnchorElement) => void
  readonly getLocation?:
    | ((question: StudyQuestion) => string | undefined)
    | undefined
}) {
  const [favouritesOnly, setFavouritesOnly] = useState(false)
  const headingId = useId()
  const [unansweredOnly, setUnansweredOnly] = useState(false)
  const [topic, setTopic] = useState('')
  const [surah, setSurah] = useState('')
  const [search, setSearch] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const topicInput = useRef<HTMLInputElement>(null)
  const normalisedTopic = topic.trim().toLowerCase()
  const query = normalizeStudySearch(search)
  const emptyMessage = library
    ? 'No saved questions yet.'
    : 'No questions on this page yet.'
  const hasFilters = Boolean(
    search || topic || surah || favouritesOnly || unansweredOnly,
  )
  const filtered = questions?.filter(
    (question) =>
      (!getLocation || getLocation(question) !== undefined) &&
      (!favouritesOnly || question.favourite) &&
      (!unansweredOnly || !question.answer) &&
      (!surah ||
        question.surah === Number(surah) ||
        question.passages?.some(
          (passage) => passage.surah === Number(surah),
        )) &&
      (!normalisedTopic ||
        question.topics?.some(
          (label) => label.toLowerCase() === normalisedTopic,
        )),
  )
  const rows = query
    ? filtered
        ?.map((question) => ({ question, rank: rankQuestion(question, query) }))
        .filter(({ rank }) => rank > 0)
        .sort((left, right) => right.rank - left.rank)
        .map(({ question }) => question)
    : filtered
  const locations =
    getLocation && rows
      ? [...new Set(rows.map(getLocation))].map((label) => ({
          label,
          items: rows.filter((question) => getLocation(question) === label),
        }))
      : undefined

  function renderRows(items: readonly StudyQuestion[]) {
    return (
      <ul className="m-0 list-none divide-y divide-ui-border p-0">
        {items.map((question) => (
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

            {library &&
              getConfirmedPassages(question).map((passage) => (
                <p key={formatPassage(passage)} className="mt-0 text-sm">
                  <bdi>{formatPassage(passage)}</bdi>
                </p>
              ))}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <section aria-labelledby={headingId}>
      <h2
        id={headingId}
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
          <label htmlFor="study-search">Search questions</label>

          <Input
            type="search"
            id="study-search"
            ref={searchInput}
            dir="auto"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />

          <label className="grid gap-1">
            Filter by Surah
            <select
              className="min-h-11 rounded-ui-control border border-ui-border bg-ui-surface px-2"
              value={surah}
              onChange={(event) => setSurah(event.currentTarget.value)}
            >
              <option value="">All Surahs</option>

              {surahNames.map((name, index) => (
                <option key={name} value={index + 1}>
                  {index + 1} · {name}
                </option>
              ))}
            </select>
          </label>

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
              variant="ghost"
              size="compact"
              icon="reset"
              onClick={() => {
                setSearch('')
                setTopic('')
                setSurah('')
                setFavouritesOnly(false)
                setUnansweredOnly(false)
                if (search) searchInput.current?.focus()
                else topicInput.current?.focus()
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      )}

      {rows?.length === 0 && (
        <p role="status">
          {hasFilters ? 'No questions match these filters.' : emptyMessage}
        </p>
      )}

      {locations
        ? locations.map(({ label, items }, index) => (
            <section
              key={label}
              aria-labelledby={`${headingId}-location-${index}`}
              className="mt-3"
            >
              <h3
                id={`${headingId}-location-${index}`}
                className="m-0 text-sm font-semibold"
              >
                <bdi>{label}</bdi>
              </h3>

              {renderRows(items)}
            </section>
          ))
        : rows && rows.length > 0 && renderRows(rows)}
    </section>
  )
}
