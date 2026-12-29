import { Button, Input } from '@scratch-pages/ui'
import { useRef, useState, type RefObject } from 'react'
import { StudyPage } from './study-page'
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
  reading,
  questions,
  accountId,
  visible,
  mushaf,
  editor,
}: {
  readonly accountId: string
  readonly notes: RefObject<HTMLHeadingElement | null>
  readonly reading: ReadingControls
  readonly questions: readonly StudyQuestion[] | undefined
  readonly visible: boolean
  readonly mushaf: ReturnType<typeof useStudyMushaf>
  readonly editor: ReturnType<typeof useQuestionDraft>
}) {
  const [logging, setLogging] = useState(false)
  const mistakes = useRef<HTMLHeadingElement>(null)
  const { pageHeading } = mushaf
  const [mistake, setMistake] = useState<MistakeDraft>()
  const [mistakeReturn, setMistakeReturn] = useState<{
    readonly trigger: HTMLButtonElement
    readonly top: number
  }>()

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

  function captureWord(word: MushafWordActivation) {
    if (saving || mistake || (draft && saveFailed)) return

    if (draft && !logging && !addingLocation) return

    if (logging) {
      setMistake({
        id: crypto.randomUUID(),
        word,
        edition: shownEdition,
        page: shownPage,
      })
    } else if (draft) {
      attachLocation(word)
    } else {
      startDraft(word.trigger, { word })
    }

    mushaf.highlightWord(word.ref)
  }

  return (
    <div className="relative flex flex-col gap-3">
      <ProtectedPage
        renderPage={(props) => (
          <div
            className={
              mistakeReturn ? '-mx-4 [&>div]:h-[calc(100dvh-4rem)]' : '-mx-4'
            }
          >
            <StudyPage
              {...props}
              reading={reading}
              tools={{ notes, mistakes }}
              onPageChange={(number) =>
                changePage(number, addingLocation ? 'capture' : 'reading')
              }
            />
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
            mistakeReturn && pageHeading.current,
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
          onClick={() => {
            const { trigger, top } = mistakeReturn

            trigger.focus({ preventScroll: true })
            setMistakeReturn(undefined)
            requestAnimationFrame(() => {
              const offset = trigger.getBoundingClientRect().top - top

              if (offset) window.scrollBy({ top: offset, behavior: 'instant' })
            })
          }}
        >
          Return to mistake history
        </Button>
      )}

      {questions?.map((question) => {
        const comparison = question.capture_details?.comparison

        if (!comparison) return null

        const { left, right } = comparison.entry.data

        return [left, right]
          .filter(
            (reference) =>
              visibleAayahs.has(reference) &&
              !protectedRefs.includes(reference),
          )
          .map((origin) => (
            <ReadingComparison
              reading={reading}
              key={`${question.id}:${origin}`}
              question={question}
              questions={questions}
              comparison={comparison}
              onRecalled={(sessionId) => rate(question.id, sessionId)}
              origin={origin}
              page={shownPage}
              source={alternate?.source}
            />
          ))
      })}

      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h2
          ref={mistakes}
          tabIndex={-1}
          className="m-0 font-ui-heading text-xl"
        >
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

          setMistakeReturn({
            trigger,
            top: trigger.getBoundingClientRect().top,
          })
          void openOriginalPage({ ...item, surah, aayah })
        }}
        onFinish={() => {
          setMistake(undefined)
          mistake?.word.trigger.focus()
        }}
      />

      {mistakeReturn && originStatus === 'failed' && (
        <p role="alert">
          Could not verify the recorded page. Try opening the word again.
        </p>
      )}
    </div>
  )
}
