import { Button, Icon, IconButton, Input } from '@scratch-pages/ui'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { StudyPage, type StudyTool } from './study-page'
import type { ReadingControls } from '@prototype/src/features/mushaf/reading-controls'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { getAayahReference } from '@prototype/src/features/study/study-mushaf-location'
import { ReadingComparison } from './reading-comparison'
import { ProtectedPage, getProtectedReferences } from './protected-page'
import {
  difficultyKey,
  getReviewSchedule,
  tryReadStudyReviews,
  saveStudyReview,
  type StudyReview,
} from '../study-review-schedule'
import type {
  MushafPageProps,
  MushafWordActivation,
} from '@prototype/src/features/mushaf/mushaf-page'
import { pageCount } from '@prototype/src/features/mushaf/mushaf-pages'
import type { useQuestionDraft } from '../questions/use-question-draft'
import {
  RecordedMistake,
  StudyMistakes,
  type MistakeDraft,
  type Observation,
} from '../study-mistakes'
import type { useStudyMushaf } from './use-study-mushaf'

export function StudyReader({
  flagCount,
  renderNotes,
  readingNote,
  reading,
  questions,
  accountId,
  visible,
  mushaf,
  editor,
}: {
  readonly accountId: string
  readonly flagCount?: number | undefined
  readonly renderNotes: (
    concealedWords: MushafPageProps['concealedWords'],
  ) => ReactNode
  readonly readingNote: boolean
  readonly reading: ReadingControls
  readonly questions: readonly StudyQuestion[] | undefined
  readonly visible: boolean
  readonly mushaf: ReturnType<typeof useStudyMushaf>
  readonly editor: ReturnType<typeof useQuestionDraft>
}) {
  const [logging, setLogging] = useState(false)
  const [mistakeSaved, setMistakeSaved] = useState(false)
  const doneLogging = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const [tool, openTool] = useState<StudyTool>()
  const { pageHeading, originStatus } = mushaf
  const [mistake, setMistake] = useState<MistakeDraft>()
  const [mistakeReturn, setMistakeReturn] = useState<Observation>()
  const historyEntry = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!mistakeSaved || logging) return

    const timer = window.setTimeout(() => setMistakeSaved(false), 3000)

    return () => window.clearTimeout(timer)
  }, [mistakeSaved, logging])

  useLayoutEffect(() => {
    if (
      mistakeReturn &&
      originStatus === 'failed' &&
      document.activeElement === document.body
    )
      historyEntry.current?.focus({ preventScroll: true })

    if (mistakeReturn) return

    historyEntry.current?.focus({ preventScroll: true })
    historyEntry.current = null
  }, [mistakeReturn, originStatus])

  useLayoutEffect(() => {
    if (logging) {
      doneLogging.current?.focus({ preventScroll: true })

      return
    }

    if (tool) panel.current?.querySelector('h2')?.focus({ preventScroll: true })
  }, [tool, logging])

  if (!visible) return null

  const {
    shownPage,
    shownEdition,
    activeWord,
    alternate,
    changePage,
    openRecordedWord,
    focusOriginalWord,
  } = mushaf
  const {
    draft,
    saving,
    saveFailed,
    startDraft,
    attachLocation,
    addingLocation,
    captureAayah,
    setCaptureAayah,
    locationPageInput,
  } = editor

  const visibleAayahs = new Set(
    mushaf.visibleWords.map(({ ref }) => getAayahReference(ref)),
  )
  const protectedRefs = getProtectedReferences(
    questions,
    shownEdition,
    shownPage,
  )

  function rate(
    questionId: string,
    sessionId: string,
    rating: StudyReview['rating'],
  ) {
    const saved = saveStudyReview(
      accountId,
      questionId,
      sessionId,
      rating,
      new Date(),
    )
    const key = difficultyKey(accountId, questionId)

    if (saved === 'again') localStorage.setItem(key, '1')
    else localStorage.removeItem(key)

    const history = tryReadStudyReviews(accountId)?.filter(
      (review) => review.questionId === questionId,
    )

    return {
      rating: saved,
      dueOn: history && getReviewSchedule(history)?.dueOn,
    }
  }

  function recordMistake(word: MushafWordActivation) {
    setMistakeSaved(false)
    openTool('Mistake history')
    setMistake({
      id: crypto.randomUUID(),
      word,
      edition: shownEdition,
      page: shownPage,
    })
    mushaf.highlightWord(word.ref)
  }

  function captureWord(word: MushafWordActivation) {
    if (saving || mistake || (draft && saveFailed)) return

    if (draft && !logging && !addingLocation) return

    if (logging) return recordMistake(word)

    if (draft) {
      attachLocation(word)
    } else {
      startDraft(word.trigger, { word })
    }

    mushaf.highlightWord(word.ref)
  }

  const comparisons =
    questions?.flatMap((question) => {
      const comparison = question.capture_details?.comparison

      if (!comparison) return []

      const { left, right } = comparison.entry.data

      const origins = [left, right].filter(
        (reference) =>
          visibleAayahs.has(reference) && !protectedRefs.includes(reference),
      )

      if (!origins.length) return []

      return (
        <ReadingComparison
          reading={reading}
          key={question.id}
          question={question}
          questions={questions}
          comparison={comparison}
          onRate={(sessionId, rating) => rate(question.id, sessionId, rating)}
          origins={origins}
          page={shownPage}
          source={alternate?.source}
        />
      )
    }) ?? []

  function changeTool(next: StudyTool | undefined) {
    if (mistakeReturn && originStatus === 'loading') mushaf.cancelPageRequest()

    setMistakeSaved(false)
    historyEntry.current = null
    setMistakeReturn(undefined)
    setLogging(false)
    openTool(next)
  }

  function closeTool() {
    if (!tool && activeWord)
      mushaf.highlightAayah(getAayahReference(activeWord))

    changeTool(undefined)
    menu.current?.querySelector('button')?.focus({ preventScroll: true })
  }

  function toolPanel(name: StudyTool, content: ReactNode) {
    return (
      <aside
        ref={panel}
        aria-label={name}
        hidden={
          logging ||
          Boolean(mistake) ||
          (name === 'Page notes' && readingNote) ||
          (mistakeReturn && originStatus === 'idle')
        }
        className={`fixed inset-x-0 bottom-[calc(3.25rem+env(safe-area-inset-bottom))] z-10 mx-auto max-h-[46dvh] max-w-xl overflow-auto border-0 border-t border-solid border-ui-border bg-ui-surface p-3 lg:right-0 lg:left-auto lg:w-[min(26rem,calc(50vw-18rem))] [&_h2]:my-2 ${name === 'Mistake history' ? 'lg:inset-y-0 lg:max-h-none lg:border-t-0 lg:border-l lg:p-5' : 'lg:max-h-[85dvh]'}`}
        onKeyDown={(event) => {
          if (
            event.key === 'Escape' &&
            !mistake &&
            event.target instanceof Node &&
            event.currentTarget.contains(event.target)
          )
            closeTool()
        }}
      >
        {!mistake && (
          <IconButton
            className="float-right text-ui-primary!"
            label="Close tools"
            icon="close"
            onClick={closeTool}
          />
        )}

        {content}
      </aside>
    )
  }

  return (
    <div className="relative flex flex-col gap-3">
      <ProtectedPage
        renderNotes={(covered) =>
          tool === 'Page notes' &&
          toolPanel(
            tool,
            renderNotes(covered ?? mushaf.visibleWords.map(({ ref }) => ref)),
          )
        }
        renderPage={(props, cues) => (
          <div
            className={
              mistakeReturn || logging
                ? '-mx-4 [&>div]:h-[calc(100dvh-6.5rem)] min-[380px]:[&>div]:h-[calc(100dvh-5rem)]'
                : '-mx-4'
            }
          >
            <StudyPage
              {...props}
              reading={reading}
              questions={questions}
              tools={{
                flagCount,
                menu,
                recordMistake,
                onToolChange: changeTool,
                onRate: rate,
              }}
              capturing={logging || Boolean(draft || mistake)}
              onPageChange={(number) => {
                changeTool(undefined)
                changePage(number, addingLocation ? 'capture' : 'reading')
              }}
            />

            {tool === 'Compare and recall' &&
              toolPanel(
                tool,
                <>
                  <h2 tabIndex={-1} className="font-ui-heading text-lg">
                    {tool}
                  </h2>

                  {cues}

                  {comparisons}

                  {!cues && !comparisons.length && (
                    <p>No comparisons or recall prompts on this page.</p>
                  )}
                </>,
              )}

            {!tool &&
              activeWord &&
              props.concealedWords?.includes(activeWord) &&
              toolPanel('Compare and recall', cues)}
          </div>
        )}
        reading={reading}
        key={
          protectedRefs.length
            ? JSON.stringify([shownPage, shownEdition, protectedRefs])
            : shownEdition
        }
        questions={questions}
        onRate={rate}
        number={shownPage}
        source={alternate?.source}
        onPageReady={mushaf.onPageReady}
        arrowKeyNavigation
        highlightedWords={activeWord ? [activeWord] : []}
        highlightedAyah={mushaf.highlightedAyah}
        onWordElement={(reference, element) =>
          focusOriginalWord(
            reference,
            element,
            mistakeReturn ? pageHeading.current : null,
          )
        }
        onWordActivate={captureWord}
      />

      {alternate && !alternate.original && (
        <Button
          icon="back"
          size="compact"
          variant="ghost"
          onClick={mushaf.returnToOriginal}
        >
          Return to original study page
        </Button>
      )}

      {alternate?.wordMismatch && (
        <p role="status">
          Showing aayah <bdi>{alternate.aayah}</bdi>. The exact word could not
          be verified.
        </p>
      )}

      <h2 ref={pageHeading} tabIndex={-1} className="sr-only top-0 m-0!">
        Page {shownPage}
      </h2>

      {addingLocation && (
        <form
          className="mb-3 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            changePage(
              Number(new FormData(event.currentTarget).get('capturePage')),
              'capture',
            )
          }}
        >
          <p className="basis-full" role="status">
            Select the word you want to link on this page.
          </p>

          <label htmlFor="study-capture-page" className="grid w-32 gap-1">
            Page
            <Input
              key={`${shownEdition}:${shownPage}`}
              ref={locationPageInput}
              id="study-capture-page"
              name="capturePage"
              type="number"
              min={1}
              max={alternate?.source.pageCount ?? pageCount}
              defaultValue={shownPage}
              required
            />
          </label>

          <Button type="submit" variant="outline">
            Go to page
          </Button>

          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={captureAayah}
              onChange={(event) => setCaptureAayah(event.currentTarget.checked)}
            />
            Link the whole aayah
          </label>
        </form>
      )}

      {(logging || mistakeSaved) && (
        <div
          className={
            logging
              ? 'flex items-center justify-between gap-2 border-t border-ui-border text-sm'
              : 'pointer-events-none fixed inset-x-0 bottom-16 mx-auto w-fit rounded-ui-control border border-ui-border bg-ui-surface px-3 py-2 text-sm'
          }
        >
          <span role="status" className="flex items-center gap-1">
            {mistakeSaved && <Icon name="check" />}

            {mistakeSaved
              ? 'Saved on this device'
              : 'Select a word to log a mistake.'}
          </span>

          {logging && (
            <Button
              ref={doneLogging}
              variant="ghost"
              className="shrink-0 px-0! text-ui-primary!"
              onClick={() => changeTool('Mistake history')}
            >
              Done logging
            </Button>
          )}
        </div>
      )}

      {mistakeReturn && originStatus === 'idle' && (
        <RecordedMistake
          item={mistakeReturn}
          onReturn={() => setMistakeReturn(undefined)}
        />
      )}

      {tool === 'Mistake history' &&
        toolPanel(
          tool,
          <StudyMistakes
            accountId={accountId}
            openingId={
              originStatus === 'loading' ? mistakeReturn?.id : undefined
            }
            failedId={originStatus === 'failed' ? mistakeReturn?.id : undefined}
            onLog={() => {
              changeTool('Mistake history')
              setLogging(true)
            }}
            draft={mistake}
            unavailable={Boolean(draft) || originStatus === 'loading'}
            onOpen={(item, trigger) => {
              historyEntry.current = trigger
              setMistakeReturn(item)
              void openRecordedWord(item)
            }}
            onFinish={(result) => {
              setMistakeSaved(result === 'saved')
              setMistake(undefined)
              if (!logging) openTool(undefined)
              mistake?.word.trigger.focus()
            }}
          />,
        )}
    </div>
  )
}
