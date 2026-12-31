import { Button, Icon, Input } from '@scratch-pages/ui'
import { useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'
import { arabicFontClassName } from '@prototype/src/features/quran/arabic-presentation'
import { type Ref, useId, useRef, useState } from 'react'
import { surahNames } from '../src/features/mushaf/surah-names'
import {
  type StudyQuestion,
  studyPath,
  topicLength,
} from '@prototype/src/features/study/study-question-client'
import {
  formatPassage,
  getConfirmedPassages,
} from '@prototype/src/features/study/study-passages'
import {
  matchesReference,
  rankQuestion,
  normalizeStudySearch,
} from './study-search'
import { EditorExcerpt, type ExcerptWords } from './questions/editor-excerpt'
import { getVisibleStudyLocation } from '@prototype/src/features/study/study-mushaf-location'
import type { MushafPageProps } from '@prototype/src/features/mushaf/mushaf-page'
import type { MushafSource } from '@prototype/src/features/mushaf/mushaf-source'

async function loadPassageText() {
  const { default: passages } = await import('virtual:study-passages')

  return new Map(passages)
}

export function StudyQuestionList({
  questions,
  failed,
  headingRef,
  onOpen,
  page,
}: {
  readonly questions: readonly StudyQuestion[] | undefined
  readonly failed: boolean
  readonly headingRef: Ref<HTMLHeadingElement>
  readonly onOpen: (question: StudyQuestion, trigger: HTMLAnchorElement) => void
  readonly page?: {
    readonly words: ExcerptWords
    readonly edition: MushafSource['edition']
    readonly concealedWords: MushafPageProps['concealedWords']
  }
}) {
  const library = !page
  const client = useAccountQueryClient()
  const passages = useQuery(
    {
      queryKey: ['study-passage-text'],
      queryFn: loadPassageText,
      enabled:
        library &&
        Boolean(
          questions?.some(
            (question) => question.surah || question.passages?.length,
          ),
        ),
    },
    client,
  )
  const headingId = useId()
  const [favouritesOnly, setFavouritesOnly] = useState(false)
  const [unansweredOnly, setUnansweredOnly] = useState(false)
  const [topic, setTopic] = useState('')
  const [surah, setSurah] = useState('')
  const [search, setSearch] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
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
  const located =
    page &&
    rows?.flatMap((question) => {
      const location = getVisibleStudyLocation(
        question,
        page.words,
        page.edition,
      )

      return location ? [{ question, location }] : []
    })
  const locations =
    located &&
    new Map(located.map(({ location }) => [location.label, location]))

  function renderRows(items: readonly StudyQuestion[]) {
    return (
      <ul className="m-0 list-none divide-y divide-ui-border p-0">
        {items.map((question) => {
          const references = library ? getConfirmedPassages(question) : []
          const [first] = references
          const excerpt =
            first &&
            passages.data?.get(
              matchesReference(references, query)
                ? query
                : `${first.surah}:${first.start}`,
            )

          return (
            <li key={question.id} className="relative py-1 wrap-anywhere">
              {library && (
                <div className="flex flex-wrap justify-end gap-x-3 pt-2 text-sm font-semibold text-ui-primary">
                  {references.map(formatPassage).map((reference) => (
                    <bdi key={reference}>{reference}</bdi>
                  ))}

                  {!first && 'Unlinked'}
                </div>
              )}

              {excerpt && (
                <p
                  lang="ar"
                  dir="rtl"
                  className={`${arabicFontClassName} m-0 line-clamp-2 text-2xl leading-loose`}
                >
                  {excerpt}
                </p>
              )}

              {library && first && !passages.isPending && !excerpt && (
                <p className="text-ui-muted">Excerpt unavailable</p>
              )}

              <a
                className="block min-h-11 scroll-mt-16 py-2 font-serif text-lg text-ui-foreground no-underline after:absolute after:inset-0 hover:underline focus-visible:after:outline-2 focus-visible:after:outline-solid focus-visible:after:outline-ui-focus"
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
          )
        })}
      </ul>
    )
  }

  return (
    <section aria-labelledby={headingId}>
      <h2
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
        className="my-2 font-serif text-xl font-bold text-ui-primary"
      >
        {library ? 'Saved questions' : 'Page notes'}
      </h2>

      {failed && <p role="alert">Could not load your questions.</p>}

      {!failed && !questions && <p role="status">Loading your questions…</p>}

      {library && questions && (
        <>
          <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-ui-primary bg-ui-background pt-2 pb-1 text-ui-primary">
            <Icon name="search" />

            <Input
              type="search"
              aria-label="Search questions"
              placeholder="Search questions"
              className="min-w-0 rounded-none! border-0! px-1! font-serif! text-lg!"
              ref={searchInput}
              dir="auto"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
          </div>

          <div className="flex scroll-mt-16 flex-wrap items-center justify-between gap-x-2 border-b border-ui-border py-1 [&_button]:scroll-mt-16">
            <Button
              variant="ghost"
              icon="controls"
              className="px-0! font-serif! text-lg! text-ui-primary!"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              Filters
              <span className={filtersOpen ? '-rotate-90' : 'rotate-90'}>
                <Icon name="next" />
              </span>
            </Button>

            {hasFilters && (
              <Button
                variant="ghost"
                size="compact"
                icon="reset"
                aria-label="Reset search and filters"
                onClick={() => {
                  setSearch('')
                  setTopic('')
                  setSurah('')
                  setFavouritesOnly(false)
                  setUnansweredOnly(false)
                  searchInput.current?.focus()
                }}
              >
                Reset
              </Button>
            )}
          </div>

          {filtersOpen && (
            <div className="grid gap-2 border-b border-ui-border py-2 [&_input]:scroll-mt-16 [&_select]:scroll-mt-16">
              <label className="grid gap-1">
                Filter by Surah
                <select
                  className="ui-field"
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
            </div>
          )}
        </>
      )}

      {(locations?.size ?? rows?.length) === 0 && (
        <p role="status">
          {hasFilters ? 'No questions match these filters.' : emptyMessage}
        </p>
      )}

      {page && located && locations
        ? Array.from(locations, ([label, location]) => (
            <div key={label} className="border-t border-ui-border pt-2 text-sm">
              <EditorExcerpt
                label={label}
                reference={location.aayah}
                words={page.words}
                concealedWords={page.concealedWords}
                selected={location.word}
              >
                {renderRows(
                  located
                    .filter((item) => item.location.label === label)
                    .map(({ question }) => question),
                )}
              </EditorExcerpt>
            </div>
          ))
        : rows && rows.length > 0 && renderRows(rows)}
    </section>
  )
}
