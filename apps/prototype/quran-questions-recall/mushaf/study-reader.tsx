import { Button, IconButton, Input } from '@scratch-pages/ui'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { StudyPage, type StudyTool } from './study-page'
import type { ReadingControls } from '@prototype/src/features/mushaf/reading-controls'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { getAayahReference } from '@prototype/src/features/study/study-mushaf-location'
import { ReadingComparison } from './reading-comparison'
import { ProtectedPage, getProtectedReferences } from './protected-page'
import { difficultyKey, saveStudyReview } from '../study-review-schedule'
import type { MushafWordActivation } from '@prototype/src/features/mushaf/mushaf-page'
import { pageCount } from '@prototype/src/features/mushaf/mushaf-pages'
import type { useQuestionDraft } from '../questions/use-question-draft'
import { StudyMistakes, type MistakeDraft } from '../study-mistakes'
import type { useStudyMushaf } from './use-study-mushaf'

export function StudyReader({
  notes,
  readingNote,
  reading,
  questions,
  accountId,
  visible,
  mushaf,
  editor,
}: {
  readonly accountId: string
  readonly notes: ReactNode
  readonly readingNote: boolean
  readonly reading: ReadingControls
  readonly questions: readonly StudyQuestion[] | undefined
  readonly visible: boolean
  readonly mushaf: ReturnType<typeof useStudyMushaf>
  readonly editor: ReturnType<typeof useQuestionDraft>
}) {
  const [logging, setLogging] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const [tool, openTool] = useState<StudyTool>()
  const { pageHeading } = mushaf
  const [mistake, setMistake] = useState<MistakeDraft>()
  const [mistakeReturn, setMistakeReturn] = useState(false)
  const historyEntry = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    if (mistakeReturn) return

    historyEntry.current?.focus({ preventScroll: true })
    historyEntry.current = null
  }, [mistakeReturn])

  useLayoutEffect(() => {
    if (tool) panel.current?.querySelector('h2')?.focus({ preventScroll: true })
  }, [tool])

  if (!visible) return null

  const {
    shownPage,
    shownEdition,
    activeWord,
    alternate,
    originStatus,
    changePage,
    openOriginalPage,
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

  function rate(questionId: string, sessionId: string) {
    saveStudyReview(accountId, questionId, sessionId, 'recalled', new Date())
    localStorage.removeItem(difficultyKey(accountId, questionId))
  }

  function recordMistake(word: MushafWordActivation) {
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
          onRecalled={(sessionId) => rate(question.id, sessionId)}
          origins={origins}
          page={shownPage}
          source={alternate?.source}
        />
      )
    }) ?? []

  function closeTool() {
    if (!tool && activeWord)
      mushaf.highlightAayah(getAayahReference(activeWord))

    openTool(undefined)
    setLogging(false)
    menu.current?.querySelector('button')?.focus({ preventScroll: true })
  }

  function toolPanel(name: StudyTool, content: ReactNode) {
    return (
      <aside
        ref={panel}
        aria-label={name}
        hidden={
          (name === 'Page notes' && readingNote) ||
          (mistakeReturn && originStatus !== 'failed')
        }
        className="fixed inset-x-0 bottom-[calc(3.25rem+env(safe-area-inset-bottom))] z-10 mx-auto max-h-[46dvh] max-w-xl overflow-auto border-0 border-t border-solid border-ui-border bg-ui-surface p-3 lg:right-0 lg:left-auto lg:max-h-[85dvh] lg:w-[min(26rem,calc(50vw-18rem))] [&_h2]:my-2"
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
        renderPage={(props, cues) => (
          <div
            className={
              mistakeReturn ? '-mx-4 [&>div]:h-[calc(100dvh-4rem)]' : '-mx-4'
            }
          >
            <StudyPage
              {...props}
              reading={reading}
              questions={questions}
              tools={{ menu, onToolChange: openTool, recordMistake }}
              capturing={logging || Boolean(draft || mistake)}
              onPageChange={(number) => {
                openTool(undefined)
                setLogging(false)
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

      {mistakeReturn && (
        <Button
          icon="back"
          variant="ghost"
          onClick={() => setMistakeReturn(false)}
        >
          Return to mistake history
        </Button>
      )}

      {tool === 'Page notes' && toolPanel(tool, notes)}

      {tool === 'Mistake history' &&
        toolPanel(
          tool,
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <h2 tabIndex={-1} className="m-0 font-ui-heading text-xl">
                Mistake history
              </h2>

              <Button
                variant="ghost"
                size="compact"
                aria-pressed={logging}
                disabled={Boolean(draft || mistake)}
                onClick={() => setLogging(!logging)}
              >
                Log mistakes
              </Button>
            </div>

            {logging && !mistake && (
              <p role="status">Select a word to record a mistake.</p>
            )}

            <StudyMistakes
              accountId={accountId}
              draft={mistake}
              unavailable={Boolean(draft) || originStatus === 'loading'}
              onOpen={(item, trigger) => {
                const [surah = 0, aayah = 0] = item.word.split(':').map(Number)

                historyEntry.current = trigger
                setMistakeReturn(true)
                void openOriginalPage({ ...item, surah, aayah })
              }}
              onFinish={() => {
                setMistake(undefined)
                if (!logging) openTool(undefined)
                mistake?.word.trigger.focus()
              }}
            />

            {mistakeReturn && originStatus === 'failed' && (
              <p role="alert">
                Could not verify the recorded page. Try opening the word again.
              </p>
            )}
          </>,
        )}
    </div>
  )
}
