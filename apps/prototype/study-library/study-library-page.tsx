import {
  type DraftComparison,
  useQuestionDraft,
} from './questions/use-question-draft'
import { DraftForm, QuestionComparison } from './questions/draft-form'
import { PrototypeTitleRow } from '../src/app/prototype-layout'
import { z } from 'zod'
import { Button, IconButton, Input } from '@scratch-pages/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { getSignInHref } from '../src/app/account-location'
import { usePrototypeSession } from '../src/app/prototype-layout'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { MushafPage, validPage } from '../src/features/mushaf/mushaf-page'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import { pageCount } from '../src/features/mushaf/mushaf-pages'
import {
  createStudyQuestionClient,
  type StudyQuestion,
  type QuestionUpdate,
  studyPath,
  StudyAnswerChangedError,
  StudySessionExpiredError,
} from './study-question-client'
import { StudyQuestionEditor } from './study-question-editor'
import {
  RemoveQuestion,
  UndoRemoval,
  useQuestionRemoval,
} from './questions/question-removal'
import { StudyQuestionList } from './study-question-list'
import { StudyRecallSession } from './recall/recall-session'
import { QuestionPassages } from './questions/question-passages'
import { QuestionAnswer } from './questions/question-answer'
import { QuestionLinks } from './questions/question-links'
import { StudyMistakes, type MistakeDraft } from './study-mistakes'
import { getVisibleStudyLocation } from './study-mushaf-location'
import { type StudySelection, useStudyMushaf } from './mushaf/use-study-mushaf'
import { EditionControls } from './mushaf/edition-controls'

type OpenQuestion = StudySelection & {
  readonly id: string
  readonly trigger: HTMLAnchorElement
  readonly scrollTop: number
}

function getStudyPage() {
  const page = Number(new URLSearchParams(window.location.search).get('page'))

  return validPage(page) ? page : 320
}

export default function StudyLibraryPage({
  getAccessToken,
  assetBaseUrl,
}: {
  readonly assetBaseUrl?: string
  readonly getAccessToken: ((accountId: string) => Promise<string>) | undefined
}) {
  const session = usePrototypeSession()
  const page = getStudyPage()
  const accountStatus = session
    ? 'Study Library is unavailable.'
    : 'Loading account…'
  const accessNotice =
    session?.status === 'guest' ? (
      <a href={getSignInHref(new URL(window.location.href))}>
        Sign in to save private questions
      </a>
    ) : (
      <p role="status">{accountStatus}</p>
    )

  return (
    <main
      className={`${prototypeShellClassName} mx-auto grid max-w-xl gap-4 px-4 py-4 font-ui-body text-ui-foreground`}
    >
      <PrototypeTitleRow>
        <h1 className="m-0 font-ui-heading text-2xl font-bold">
          Study Library
        </h1>
      </PrototypeTitleRow>
      {session?.status === 'authenticated' && getAccessToken ? (
        <AccountStudy
          key={session.identity.id}
          accountId={session.identity.id}
          getAccessToken={getAccessToken}
          page={page}
        />
      ) : (
        <>
          <MushafPage number={page} assetBaseUrl={assetBaseUrl} />
          {accessNotice}
        </>
      )}
    </main>
  )
}

function AccountStudy({
  accountId,
  getAccessToken,
  page: initialPage,
}: {
  readonly accountId: string
  readonly getAccessToken: (accountId: string) => Promise<string>
  readonly page: number
}) {
  const recall =
    new URLSearchParams(window.location.search).get('view') === 'recall'
  const client = useMemo(
    () => createStudyQuestionClient(accountId, () => getAccessToken(accountId)),
    [accountId, getAccessToken],
  )
  const lifetime = useRef<AbortController | null>(null)
  const [requestedQuestion] = useState(
    () =>
      z
        .uuid()
        .safeParse(new URLSearchParams(window.location.search).get('question'))
        .data,
  )
  const [directView, setDirectView] = useState(Boolean(requestedQuestion))
  const [library, setLibrary] = useState(
    () => new URLSearchParams(window.location.search).get('view') === 'library',
  )
  const queryClient = useAccountQueryClient()
  const questionList = queryOptions({
    queryKey: ['study-questions', accountId],
    queryFn: ({ signal }) => client.list(signal),
  })
  const {
    data: questions,
    error: listError,
    refetch,
  } = useQuery(questionList, queryClient)
  const loadFailed = !questions && !!listError
  const notesHeading = useRef<HTMLHeadingElement>(null)
  const [favouriteStatus, setFavouriteStatus] = useState<
    'idle' | 'saving' | 'failed'
  >('idle')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [logging, setLogging] = useState(false)
  const [mistake, setMistake] = useState<MistakeDraft>()
  const [mistakeReturn, setMistakeReturn] = useState<{
    readonly trigger: HTMLButtonElement
    readonly top: number
  }>()
  const [open, setOpen] = useState<OpenQuestion>()
  const [libraryReturn, setLibraryReturn] = useState<OpenQuestion>()
  const [comparison, setComparison] = useState<DraftComparison>()
  const detailHeading = useRef<HTMLHeadingElement>(null)
  const directQuestion = directView
    ? questions?.find(({ id }) => id === requestedQuestion)
    : undefined
  const openedId = comparison?.openedId ?? open?.id
  const detail = openedId
    ? questions?.find(({ id }) => id === openedId)
    : directQuestion
  const detailId = detail?.id
  const mushaf = useStudyMushaf(initialPage, leaveLibrary, detailId)
  const {
    page,
    shownPage,
    shownEdition,
    visibleWords,
    activeWord,
    alternate,
    selected,
    selectedAyah,
    originStatus,
    changeCapturePage,
    openOriginalPage,
    openPassage,
    focusOriginalWord,
  } = mushaf
  const editor = useQuestionDraft({
    comparison,
    setComparison,
    client,
    lifetime,
    questions,
    mushaf,
    reload: async () => (await refetch({ throwOnError: true })).data,
    onExpired: () => setSessionExpired(true),
  })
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

  function changeQuestion(question: OpenQuestion | undefined) {
    if (detailId) mushaf.cancelQuestionPage(detailId)

    setOpen(question)
  }

  function leaveLibrary() {
    setDirectView(false)
    if (library && open) setLibraryReturn(open)
    setLibrary(false)
    setOpen(undefined)
  }

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller

    return () => controller.abort()
  }, [])

  useEffect(() => {
    setFavouriteStatus('idle')
    if (comparison?.openedId) {
      const frame = requestAnimationFrame(() => detailHeading.current?.focus())

      return () => cancelAnimationFrame(frame)
    }

    if (detailId) detailHeading.current?.focus()

    return undefined
  }, [detailId, comparison?.openedId])

  const removalActions = useQuestionRemoval({
    client,
    lifetime,
    onExpired: () => setSessionExpired(true),
    focusNotes: () =>
      requestAnimationFrame(() => notesHeading.current?.focus()),
    reload: async () => {
      await refetch({ throwOnError: true })
    },
    onRemoved: (id) => {
      mushaf.cancelQuestionPage(id)

      queryClient.setQueryData(questionList.queryKey, (rows) =>
        rows?.filter((row) => row.id !== id),
      )

      setOpen((current) => (current?.id === id ? undefined : current))

      if (!directView) return

      setDirectView(false)
      setLibrary(true)
    },
  })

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

  async function updateQuestion(
    question: StudyQuestion,
    changes: QuestionUpdate,
  ) {
    const signal = lifetime.current?.signal
    if (!signal) throw new Error('Question unavailable.')

    try {
      const updated = await client.update(question, changes, signal)
      if (signal.aborted) return

      queryClient.setQueryData(questionList.queryKey, (rows) =>
        rows?.map((row) => (row.id === question.id ? updated : row)),
      )
    } catch (error) {
      if (error instanceof StudyAnswerChangedError && !signal.aborted) {
        await refetch({ throwOnError: true })
      }

      if (error instanceof StudySessionExpiredError && !signal.aborted)
        setSessionExpired(true)
      throw error
    }
  }

  async function toggleFavourite(question: StudyQuestion) {
    setFavouriteStatus('saving')

    try {
      await updateQuestion(question, { favourite: !question.favourite })
      setFavouriteStatus('idle')
    } catch {
      setFavouriteStatus('failed')
    }
  }

  if (sessionExpired || listError instanceof StudySessionExpiredError) {
    const destination = new URL(
      getSignInHref(new URL(window.location.href)),
      window.location.origin,
    )
    destination.searchParams.set('reason', 'expired')

    return (
      <section aria-label="Session expired">
        <p role="alert">Your session expired.</p>
        <a
          href={destination.pathname + destination.search}
          className="text-ui-primary underline"
        >
          Sign in again
        </a>
      </section>
    )
  }

  const navigation = (
    <nav aria-label="Study Library" className="flex flex-wrap gap-3">
      <a
        href={`${studyPath}?page=${page}`}
        aria-current={!recall && !library && !directView ? 'page' : undefined}
        className="min-h-11 py-2 text-ui-primary underline"
      >
        Mushaf
      </a>
      <a
        href={`${studyPath}?view=library`}
        aria-current={library && !directView ? 'page' : undefined}
        className="min-h-11 py-2 text-ui-primary underline"
      >
        Library
      </a>
      <a
        href={`${studyPath}?view=recall`}
        aria-current={recall ? 'page' : undefined}
        className="min-h-11 py-2 text-ui-primary underline"
      >
        Recall
      </a>
    </nav>
  )

  if (recall) {
    return (
      <>
        {navigation}
        {questions && (
          <StudyRecallSession
            accountId={accountId}
            questionId={requestedQuestion}
            questions={questions}
          />
        )}
        {loadFailed && <p role="alert">Could not load your saved questions.</p>}
        {!questions && !loadFailed && (
          <p role="status">Loading your questions…</p>
        )}
      </>
    )
  }

  return (
    <>
      {navigation}
      {!library && libraryReturn && (
        <Button
          icon="back"
          size="compact"
          variant="ghost"
          className="justify-self-start"
          disabled={Boolean(draft)}
          onClick={() => {
            setLibrary(true)
            setLibraryReturn(undefined)
            setOpen(undefined)
            requestAnimationFrame(() => {
              libraryReturn.trigger.focus({ preventScroll: true })
              const scrolling = document.scrollingElement
              if (scrolling) scrolling.scrollTop = libraryReturn.scrollTop
            })
          }}
        >
          Return to library results
        </Button>
      )}
      {!directView && !library && (
        <div>
          <EditionControls controls={mushaf.controls} />
          <h2 className="font-ui-heading text-lg font-semibold">
            {shownEdition === 'foundation-1441h'
              ? 'Quran Foundation 1441H'
              : 'QUL 1421H'}{' '}
            · Page {shownPage}
          </h2>
          {addingLocation && (
            <form
              className="mb-3 flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                changeCapturePage(
                  Number(new FormData(event.currentTarget).get('capturePage')),
                )
              }}
            >
              <p className="basis-full" role="status">
                Select the word you want to link on this Mushaf page.
              </p>
              <label htmlFor="study-capture-page" className="grid w-32 gap-1">
                Mushaf page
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
                  onChange={(event) =>
                    setCaptureAayah(event.currentTarget.checked)
                  }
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

                  if (offset)
                    window.scrollBy({ top: offset, behavior: 'instant' })
                })
              }}
            >
              Return to mistake history
            </Button>
          )}
          <Button
            variant="outline"
            aria-pressed={logging}
            disabled={Boolean(draft || mistake)}
            onClick={() => setLogging(!logging)}
          >
            Log mistakes
          </Button>
          {logging && !mistake && (
            <p role="status">Select a word to record a mistake.</p>
          )}
          <MushafPage
            number={shownPage}
            source={alternate?.source}
            onPageReady={mushaf.onPageReady}
            arrowKeyNavigation
            highlightedWords={activeWord ? [activeWord] : []}
            highlightedAyah={mushaf.highlightedAyah}
            onWordElement={focusOriginalWord}
            onWordActivate={captureWord}
          />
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
      )}
      {library && !directView && (
        <Button
          icon="add"
          size="compact"
          className="justify-self-start"
          disabled={Boolean(draft)}
          onClick={(event) => startDraft(event.currentTarget)}
        >
          New unlinked question
        </Button>
      )}
      {library && !directView && (
        <Button
          icon="add"
          variant="ghost"
          size="compact"
          className="justify-self-start"
          disabled={Boolean(draft)}
          onClick={(event) =>
            startDraft(event.currentTarget, { importing: true })
          }
        >
          Paste a ChatGPT answer
        </Button>
      )}
      {draft && (
        <div hidden={Boolean(comparison)}>
          <DraftForm form={editor.form} library={library} />
        </div>
      )}
      <QuestionComparison review={editor.review} />
      {!directView && (library || libraryReturn) && (
        <div hidden={!library}>
          <StudyQuestionList
            questions={questions}
            library
            failed={loadFailed}
            headingRef={library ? notesHeading : null}
            onOpen={(question, trigger) =>
              changeQuestion({
                id: question.id,
                trigger,
                scrollTop: document.scrollingElement?.scrollTop ?? 0,
                previousWord: selected,
                previousAyah: selectedAyah,
              })
            }
          />
        </div>
      )}
      {!directView && !library && (
        <StudyQuestionList
          key={page}
          questions={questions}
          getLocation={(question) =>
            getVisibleStudyLocation(question, visibleWords, shownEdition)?.label
          }
          library={false}
          failed={loadFailed}
          headingRef={notesHeading}
          onOpen={(question, trigger) => {
            changeQuestion({
              id: question.id,
              trigger,
              scrollTop: document.scrollingElement?.scrollTop ?? 0,
              previousWord: open ? open.previousWord : selected,
              previousAyah: open ? open.previousAyah : selectedAyah,
              previousAlternate: open?.previousAlternate ?? alternate,
            })
            mushaf.highlightQuestion(question)
          }}
        />
      )}
      <UndoRemoval actions={removalActions} />
      {directView && !questions && !loadFailed && (
        <p role="status">Loading your question…</p>
      )}
      {directView && loadFailed && (
        <p role="alert">Could not load your question.</p>
      )}
      {directView && questions && !directQuestion && (
        <p>Question unavailable.</p>
      )}
      {detail && (
        <section
          aria-labelledby="study-question-title"
          className="min-w-0 rounded-ui-card border border-ui-border bg-ui-surface p-4"
        >
          <h2
            id="study-question-title"
            className="wrap-anywhere font-ui-heading text-xl font-bold"
            ref={detailHeading}
            tabIndex={-1}
            dir="auto"
          >
            {detail.display_title ?? detail.question}
          </h2>
          {detail.answer?.trim() && (
            <a
              href={`${studyPath}?view=recall&question=${detail.id}`}
              className="inline-block min-h-11 py-2 text-ui-primary underline"
            >
              Practise this answer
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
              {detail.capture_details.summary}
            </p>
          )}
          <QuestionPassages
            accountId={accountId}
            detail={detail}
            opening={originStatus === 'loading'}
            openPassage={openPassage}
          />
          <QuestionAnswer
            detail={detail}
            onUpdate={(support) =>
              updateQuestion(detail, { answer_support: support })
            }
          />
          {Boolean(detail.topics?.length) && (
            <ul
              aria-label="Topics"
              className="flex list-none flex-wrap gap-2 p-0"
            >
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
          <fieldset
            aria-label="Question actions"
            className="mx-0 my-2 flex min-w-0 flex-wrap items-center gap-2 border-0 border-t border-solid border-ui-border p-0 pt-2 [&_form]:w-full"
          >
            <Button
              icon="add"
              variant="ghost"
              size="compact"
              disabled={Boolean(draft)}
              onClick={(event) =>
                startDraft(event.currentTarget, { parentId: detail.id })
              }
            >
              Add follow-up
            </Button>
            <IconButton
              icon="favourite"
              label="Favourite"
              aria-pressed={Boolean(detail.favourite)}
              disabled={favouriteStatus === 'saving'}
              onClick={() => void toggleFavourite(detail)}
            />
            {favouriteStatus === 'failed' && (
              <p role="alert">Could not change favourite. Try again.</p>
            )}
            <StudyQuestionEditor
              key={detail.id}
              question={detail}
              onUpdate={(changes) => updateQuestion(detail, changes)}
            />
          </fieldset>
          <RemoveQuestion actions={removalActions} detail={detail} />
          {(directView || library) && detail.page !== null && (
            <Button
              variant="outline"
              disabled={originStatus === 'loading'}
              onClick={() => void openOriginalPage(detail)}
            >
              {originStatus === 'loading'
                ? 'Opening original Mushaf page…'
                : 'Open original Mushaf page'}
            </Button>
          )}
          {originStatus === 'failed' && (
            <p role="alert">
              Could not verify the original Mushaf page. Try again.
            </p>
          )}
          {open && (
            <IconButton
              icon="close"
              label="Close question"
              onClick={() => {
                changeQuestion(undefined)
                mushaf.restoreSelection(open)
                const returnTarget = open.trigger.isConnected
                  ? open.trigger
                  : notesHeading.current
                returnTarget?.focus({ preventScroll: true })
                const scrolling = document.scrollingElement
                if (scrolling) scrolling.scrollTop = open.scrollTop
              }}
            />
          )}
        </section>
      )}
    </>
  )
}
