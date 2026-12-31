import { Button, Icon, IconButton } from '@scratch-pages/ui'
import { plannerPath } from '@prototype/src/app/account-location'
import { getConfirmedPassages } from '@prototype/src/features/study/study-passages'
import { StudyPassageComparison } from '../study-passage-comparison'
import { StudyMemoryMap } from '../study-memory-map'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import type { useStudyMushaf } from '../mushaf/use-study-mushaf'
import {
  type StudyQuestion,
  studyPath,
} from '@prototype/src/features/study/study-question-client'
import { StudyQuestionEditor } from '../study-question-editor'
import { QuestionAnswer } from './question-answer'
import { QuestionLinks } from './question-links'
import { QuestionPassages } from './question-passages'
import { PassageLink } from '../reference-button'
import { getStudyPassageWord } from '@prototype/src/features/study/study-mushaf-location'
import { isQafHistory } from '../qaf-answer'
import { RemoveQuestion, type useQuestionRemoval } from './question-removal'
import type { useStudyQuestions } from '@prototype/src/features/study/use-study-questions'

export function QuestionDetail({
  menu,
  page,
  accountId,
  detail,
  questions,
  comparing,
  focusOnOpen = true,
  mushaf,
  showOriginalPage,
  updateQuestion,
  removalActions,
  onFollowUp,
  onClose,
}: {
  readonly menu: ReactNode
  readonly page: number
  readonly accountId: string
  readonly detail: StudyQuestion
  readonly questions: readonly StudyQuestion[] | undefined
  readonly comparing: boolean
  readonly focusOnOpen?: boolean
  readonly mushaf: Pick<
    ReturnType<typeof useStudyMushaf>,
    'originStatus' | 'openPassage' | 'openOriginalPage' | 'cancelQuestionPage'
  >
  readonly showOriginalPage: boolean
  readonly updateQuestion: ReturnType<
    typeof useStudyQuestions
  >['updateQuestion']
  readonly removalActions: ReturnType<typeof useQuestionRemoval>
  readonly onFollowUp: ((trigger: HTMLButtonElement) => void) | undefined
  readonly onClose: (() => void) | undefined
}) {
  const { originStatus, openPassage, openOriginalPage } = mushaf
  const Heading = menu ? 'h1' : 'span'
  const detailId = detail.id
  const [toolsOpen, setToolsOpen] = useState(false)
  const [favouriteStatus, setFavouriteStatus] = useState<
    'idle' | 'saving' | 'failed'
  >('idle')
  const detailHeading = useRef<HTMLHeadingElement>(null)
  const focusHeading = useRef(focusOnOpen)

  useEffect(() => {
    setFavouriteStatus('idle')

    if (!focusHeading.current) return

    if (comparing) {
      const frame = requestAnimationFrame(() => detailHeading.current?.focus())

      return () => cancelAnimationFrame(frame)
    }

    if (detailId) detailHeading.current?.focus()

    return undefined
  }, [detailId, comparing])

  async function toggleFavourite(question: StudyQuestion) {
    setFavouriteStatus('saving')

    try {
      await updateQuestion(question, { favourite: !question.favourite })
      setFavouriteStatus('idle')
    } catch {
      setFavouriteStatus('failed')
    }
  }

  return (
    <section
      aria-labelledby="study-question-title"
      className="min-w-0 wrap-anywhere pb-6"
    >
      <div className="flex items-center justify-between gap-2 text-ui-primary">
        {onClose ? (
          <IconButton icon="back" label="Close question" onClick={onClose} />
        ) : (
          <a
            href={`${studyPath}?view=library&page=${page}`}
            aria-label="Library"
            className="grid size-11 place-items-center text-ui-primary focus-visible:outline-2 focus-visible:outline-ui-focus"
          >
            <Icon name="back" />
          </a>
        )}

        <Heading className="m-0 grow font-serif text-xl font-bold">
          Question
        </Heading>

        <IconButton
          icon="favourite"
          label="Favourite"
          aria-pressed={Boolean(detail.favourite)}
          disabled={favouriteStatus === 'saving'}
          onClick={() => void toggleFavourite(detail)}
        />

        {menu}
      </div>

      {favouriteStatus === 'failed' && (
        <p role="alert">Could not change favourite. Try again.</p>
      )}

      <QuestionPassages
        detail={detail}
        opening={originStatus === 'loading'}
        openPassage={openPassage}
      />

      <h2
        id="study-question-title"
        className="mt-2 wrap-anywhere font-serif text-2xl font-semibold"
        ref={detailHeading}
        tabIndex={-1}
        dir="auto"
      >
        {detail.display_title ?? detail.question}
      </h2>

      {detail.reading?.[0] && (
        <a
          className="flex min-h-11 items-center text-ui-primary underline"
          href={`${plannerPath}?question=${detail.id}`}
        >
          Back to page {detail.reading[0].page} in Planner
        </a>
      )}

      {detail.display_title && (
        <p className="wrap-anywhere" dir="auto">
          {detail.question}
        </p>
      )}

      {detail.capture_details?.summary && (
        <p
          className="whitespace-pre-wrap wrap-anywhere font-semibold"
          dir="auto"
        >
          {isQafHistory(detail)
            ? detail.capture_details.summary.replace(
                / · Original edition · (?:Unknown|QUL 1405H|QUL 1421H|Quran Foundation 1441H)(?: · Imported · (?:QUL 1405H|QUL 1421H|Quran Foundation 1441H))?/u,
                '',
              )
            : detail.capture_details.summary}
        </p>
      )}

      <QuestionAnswer
        detail={detail}
        renderLocation={(target) => {
          const passage =
            typeof target === 'string'
              ? detail.passages?.find(
                  (item) => getStudyPassageWord(item) === target,
                )
              : target

          if (!passage) return null

          return (
            <PassageLink
              action="Open passage"
              passage={passage}
              inline={Boolean(detail.capture_details?.sequence)}
              opening={originStatus === 'loading'}
              openPassage={openPassage}
            />
          )
        }}
        onUpdate={(support) =>
          updateQuestion(detail, { answer_support: support })
        }
      />

      {Boolean(detail.topics?.length) && (
        <ul aria-label="Topics" className="flex list-none flex-wrap gap-2 p-0">
          {detail.topics?.map((topic) => (
            <li
              key={topic}
              className="rounded-ui-control bg-ui-background px-2 py-1"
            >
              <bdi>{topic}</bdi>
            </li>
          ))}
        </ul>
      )}

      {detail.personal_note && (
        <section aria-label="Personal note">
          <h3 className="font-semibold">Personal note</h3>

          <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
            {detail.personal_note}
          </p>
        </section>
      )}

      {detail.image_data && detail.image_description && (
        <img
          src={detail.image_data}
          alt={detail.image_description}
          className="max-h-80 max-w-full object-contain"
        />
      )}

      <QuestionLinks detail={detail} questions={questions} />

      <Button
        variant="ghost"
        icon="controls"
        aria-expanded={toolsOpen}
        className="w-full rounded-none! border-y! border-solid! border-ui-border! px-0! font-serif! text-lg! text-ui-primary!"
        onClick={() => setToolsOpen(!toolsOpen)}
      >
        <span className="grow text-left">Study tools</span>

        <span className={toolsOpen ? '-rotate-90' : 'rotate-90'}>
          <Icon name="next" />
        </span>
      </Button>

      <div
        hidden={!toolsOpen}
        className="[&_fieldset]:mx-0 [&_fieldset]:min-w-0 [&_fieldset]:border-0 [&_fieldset]:px-0 [&_legend]:pt-3 [&_legend]:font-semibold [&_legend]:text-ui-primary"
      >
        <fieldset className="grid gap-2">
          <legend>Study</legend>

          <StudyPassageComparison passages={getConfirmedPassages(detail)} />

          <StudyMemoryMap
            accountId={accountId}
            question={detail}
            onOpen={openPassage}
          />

          {detail.answer?.trim() && (
            <a
              href={`${studyPath}?view=recall&question=${detail.id}`}
              className="flex min-h-11 w-fit items-center text-ui-primary underline focus-visible:outline-2 focus-visible:outline-ui-focus"
            >
              Practise this answer
            </a>
          )}
        </fieldset>

        <fieldset className="grid justify-items-start gap-2 [&_form]:w-full">
          <legend>Manage</legend>

          <StudyQuestionEditor
            question={detail}
            onStartEdit={() => mushaf.cancelQuestionPage(detail.id)}
            onUpdate={(changes) => updateQuestion(detail, changes)}
          />

          <Button
            icon="add"
            variant="ghost"
            size="compact"
            disabled={!onFollowUp}
            onClick={(event) => onFollowUp?.(event.currentTarget)}
          >
            Add follow-up
          </Button>

          <RemoveQuestion actions={removalActions} detail={detail} />
        </fieldset>
      </div>

      {showOriginalPage && detail.page !== null && (
        <Button
          variant="outline"
          disabled={originStatus === 'loading'}
          onClick={() => void openOriginalPage(detail)}
        >
          {originStatus === 'loading'
            ? 'Opening original page…'
            : 'Open original page'}
        </Button>
      )}

      {originStatus === 'failed' && (
        <p role="alert">Could not verify the original page. Try again.</p>
      )}
    </section>
  )
}
