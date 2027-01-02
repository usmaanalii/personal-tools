import { StudyReader } from './mushaf/study-reader'
import { StudyHistoryForm } from './study-history-form'
import { QuestionDetail } from './questions/question-detail'
import { useStudyQuestions } from '@prototype/src/features/study/use-study-questions'
import {
  type DraftComparison,
  useQuestionDraft,
} from './questions/use-question-draft'
import { DraftForm, QuestionComparison } from './questions/draft-form'
import {
  PrototypePageMenu,
  PrototypeTitleRow,
} from '../src/app/prototype-layout'
import { PrototypeLogo } from '../src/app/prototype-logo'
import { z } from 'zod'
import { Button, Icon, IconButton } from '@scratch-pages/ui'
import {
  type ComponentProps,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { getSignInHref } from '../src/app/account-location'
import { usePrototypeSession } from '../src/app/prototype-layout'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { validPage } from '../src/features/mushaf/mushaf-page'
import { StudyPage } from './mushaf/study-page'
import {
  type ReadingControls,
  useReadingControls,
} from '../src/features/mushaf/reading-controls'
import { ReadingMenuLinks } from '../src/features/mushaf/reading-menu-links'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { useReadingEdition } from '../src/app/reading-settings'
import type { MushafSource } from '../src/features/mushaf/mushaf-source'
import { studyPath } from '@prototype/src/features/study/study-question-client'
import { UndoRemoval, useQuestionRemoval } from './questions/question-removal'
import { StudyQuestionList } from './study-question-list'
import { StudyRecallSession } from './recall/recall-session'
import { useSavedFlags } from './recall/saved-flags'
import { type StudySelection, useStudyMushaf } from './mushaf/use-study-mushaf'

export const studyShell = `${prototypeShellClassName} font-ui-body text-ui-foreground [body:has(&)]:[--theme-background:#fdf7eb] [body:has(&)]:[--theme-surface:var(--theme-background)] [body:has(&)]:[--theme-foreground:#191410] [body:has(&)]:[--theme-primary:#893615] [body:has(&)]:[--theme-primary-hover:#66270e] [body:has(&)]:[--theme-focus:var(--theme-primary)] [body:has(&)]:[--theme-border:#cdbba7] [body:has(&)]:[--theme-muted:#66564b]`

type OpenQuestion = StudySelection & {
  readonly id: string
  readonly trigger: HTMLAnchorElement
  readonly scrollTop: number
}

function getStudyPage() {
  const page = Number(new URLSearchParams(window.location.search).get('page'))

  return validPage(page) ? page : 320
}

export default function QuranQuestionsRecallPage({
  getAccessToken,
  assetBaseUrl,
}: {
  readonly assetBaseUrl?: string
  readonly getAccessToken: ((accountId: string) => Promise<string>) | undefined
}) {
  const session = usePrototypeSession()
  const reading = useReadingControls('Quran Questions & Recall')
  const [page, setPage] = useState(getStudyPage)
  const edition = useReadingEdition()
  const [initialSource] = useState(() => createEditionSource(edition))
  const accountStatus = session
    ? 'Quran Questions & Recall is unavailable.'
    : 'Loading account…'

  return (
    <main className={studyShell}>
      {session?.status === 'authenticated' && getAccessToken ? (
        <div className="mx-auto grid max-w-xl grid-cols-1 gap-4 px-4">
          <AccountStudy
            reading={reading}
            key={session.identity.id}
            accountId={session.identity.id}
            getAccessToken={getAccessToken}
            page={page}
            initialSource={initialSource}
          />
        </div>
      ) : (
        <>
          <StudyPage
            onPageChange={setPage}
            number={page}
            assetBaseUrl={assetBaseUrl}
            reading={reading}
          />

          {session?.status !== 'guest' && <p role="status">{accountStatus}</p>}
        </>
      )}
    </main>
  )
}

function AccountStudy({
  reading,
  accountId,
  getAccessToken,
  page: initialPage,
  initialSource,
}: {
  readonly initialSource: MushafSource | undefined
  readonly reading: ReadingControls
  readonly accountId: string
  readonly getAccessToken: (accountId: string) => Promise<string>
  readonly page: number
}) {
  const view = new URLSearchParams(window.location.search).get('view')
  const savedReview = view === 'flags'
  const recall = view === 'recall' || savedReview
  const {
    questions,
    loadFailed,
    retry,
    sessionExpired,
    updateQuestion,
    removeFromCache,
    reload,
    operations,
  } = useStudyQuestions(accountId, getAccessToken, 'library')
  const saved = useSavedFlags(accountId, questions)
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
  const notesHeading = useRef<HTMLHeadingElement>(null)
  const [historyScroll, setHistoryScroll] = useState<number>()
  const historyOpen = historyScroll !== undefined
  const historyButton = useRef<HTMLButtonElement>(null)
  const pendingNotesFocus = useRef(false)
  const [open, setOpen] = useState<OpenQuestion>()
  const [libraryReturn, setLibraryReturn] = useState<OpenQuestion>()
  const [comparison, setComparison] = useState<DraftComparison>()
  const directQuestion = directView
    ? questions?.find(({ id }) => id === requestedQuestion)
    : undefined
  const openedId = comparison?.openedId ?? open?.id
  const detail = openedId
    ? questions?.find(({ id }) => id === openedId)
    : directQuestion
  const detailId = detail?.id
  const pageKey = `study-page:${accountId}`
  const [savedPage] = useState(() => {
    try {
      return Number(localStorage.getItem(pageKey))
    } catch {
      return undefined
    }
  })
  const [pageUnavailable, setPageUnavailable] = useState(
    savedPage === undefined,
  )
  const restore = !new URLSearchParams(window.location.search).has('page')
  const mushaf = useStudyMushaf(
    restore && savedPage && validPage(savedPage) ? savedPage : initialPage,
    leaveLibrary,
    detailId,
    initialSource,
  )

  useEffect(() => {
    if (recall || library || directView) return

    try {
      localStorage.setItem(pageKey, String(mushaf.shownPage))
    } catch {
      setPageUnavailable(true)
    }
  }, [pageKey, mushaf.shownPage, recall, library, directView])

  const {
    page,
    shownPage,
    shownEdition,
    visibleWords,
    alternate,
    selected,
    selectedAyah,
  } = mushaf
  const historySource = useMemo(
    () => createEditionSource(shownEdition),
    [shownEdition],
  )
  const editor = useQuestionDraft({
    onStartDraft: cancelCurrentQuestionPage,
    comparison,
    setComparison,
    ...operations,
    questions,
    mushaf,
    reload,
  })
  const { draft, startDraft } = editor

  function cancelCurrentQuestionPage() {
    if (detailId) mushaf.cancelQuestionPage(detailId)
  }

  function changeQuestion(question: OpenQuestion | undefined) {
    cancelCurrentQuestionPage()
    setOpen(question)
  }

  const openLibraryQuestion: ComponentProps<
    typeof StudyQuestionList
  >['onOpen'] = (question, trigger) =>
    changeQuestion({
      id: question.id,
      trigger,
      scrollTop: document.scrollingElement?.scrollTop ?? 0,
      previousWord: selected,
      previousAyah: selectedAyah,
    })

  function closeHistory() {
    flushSync(() => setHistoryScroll(undefined))
    historyButton.current?.focus({ preventScroll: true })

    const scrolling = document.scrollingElement
    if (scrolling && historyScroll !== undefined)
      scrolling.scrollTop = historyScroll
  }

  function leaveLibrary() {
    setDirectView(false)
    if (library && open) setLibraryReturn(open)
    setLibrary(false)
    setOpen(undefined)
  }

  const removalActions = useQuestionRemoval({
    ...operations,
    focusNotes: () => {
      pendingNotesFocus.current = true
    },
    reload: async () => {
      await reload()
    },
    onRemoved: (id) => {
      mushaf.cancelQuestionPage(id)

      removeFromCache(id)

      setOpen((current) => (current?.id === id ? undefined : current))

      if (!directView) return

      setDirectView(false)
      setLibrary(true)
    },
  })

  useLayoutEffect(() => {
    if (!pendingNotesFocus.current || removalActions.changingQuestions) return

    pendingNotesFocus.current = false

    if (document.activeElement === document.body) notesHeading.current?.focus()
  }, [removalActions.changingQuestions])

  const returning = useRef<OpenQuestion>(null)

  useLayoutEffect(() => {
    const previous = returning.current

    if (open || !previous) return

    returning.current = null
    const target = previous.trigger.isConnected
      ? previous.trigger
      : notesHeading.current
    target?.focus({ preventScroll: true })
    const scrolling = document.scrollingElement

    if (scrolling) scrolling.scrollTop = previous.scrollTop
  }, [open])

  function closeQuestion() {
    if (comparison?.openedId) return editor.review.returnToDraft()

    if (!open) return

    returning.current = open
    changeQuestion(undefined)
    mushaf.restoreSelection(open)
  }

  if (sessionExpired) {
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
    <>
      <PrototypeTitleRow links={<ReadingMenuLinks reading={reading} />}>
        <h1 className="m-0 flex items-center gap-2 pt-4 font-ui-heading text-2xl font-bold">
          <PrototypeLogo name="library" className="size-9 shrink-0" />
          Quran Questions & Recall
        </h1>
      </PrototypeTitleRow>

      <nav
        aria-label="Quran Questions & Recall"
        className="flex flex-wrap gap-3"
      >
        <a
          href={`${studyPath}?page=${shownPage}`}
          aria-current={!recall && !library && !directView ? 'page' : undefined}
          className="min-h-11 py-2 text-ui-primary underline"
        >
          Reader
        </a>

        <a
          href={`${studyPath}?view=library&page=${shownPage}`}
          aria-current={library && !directView ? 'page' : undefined}
          className="min-h-11 py-2 text-ui-primary underline"
        >
          Library
        </a>

        <a
          href={`${studyPath}?view=recall&page=${shownPage}`}
          aria-current={recall ? 'page' : undefined}
          className="min-h-11 min-w-11 py-2 text-ui-primary underline"
        >
          Recall
        </a>
      </nav>
    </>
  )

  const warning = (pageUnavailable || saved.unavailable) && (
    <p role="status">Changes may only last for this visit.</p>
  )

  if (recall) {
    return (
      <>
        {navigation}

        {warning}

        {questions && (
          <StudyRecallSession
            savedReview={savedReview}
            saved={saved}
            reading={reading}
            returnHref={`${studyPath}?page=${shownPage}`}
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
      {!detail &&
        (directView || (library && (draft || historyOpen))) &&
        navigation}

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

      {loadFailed && !library && (
        <Button variant="outline" onClick={() => void retry()}>
          Retry questions
        </Button>
      )}

      {!directView && !library && !questions && !loadFailed && (
        <p role="status">Loading your questions…</p>
      )}

      {warning}

      <StudyReader
        flagCount={questions && saved.flags.length}
        readingNote={Boolean(detail)}
        reading={reading}
        questions={questions}
        accountId={accountId}
        visible={!directView && !library && Boolean(questions || loadFailed)}
        mushaf={mushaf}
        editor={editor}
        renderNotes={(concealedWords) => (
          <>
            <StudyQuestionList
              key={page}
              questions={questions}
              page={{
                words: visibleWords,
                edition: shownEdition,
                concealedWords,
              }}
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

            <a
              className="inline-flex min-h-11 items-center text-ui-primary underline"
              href={`${studyPath}?page=${shownPage}`}
            >
              Reader
            </a>
          </>
        )}
      />

      {library && !directView && !historyOpen && (
        <div hidden={Boolean(detail || draft)}>
          <PrototypeTitleRow
            links={
              <ReadingMenuLinks
                reading={reading}
                menuLinks={
                  <a
                    href={`${studyPath}?view=recall&page=${shownPage}`}
                    className="flex min-h-11 items-center gap-2"
                  >
                    <Icon name="history" /> Recall
                  </a>
                }
              />
            }
          >
            <a
              href={`${studyPath}?page=${shownPage}`}
              aria-label={`Return to page ${shownPage}`}
              className="grid size-11 shrink-0 place-items-center text-ui-primary focus-visible:outline-2 focus-visible:outline-ui-focus"
            >
              <Icon name="back" />
            </a>

            <h1 className="my-2 grow font-serif text-2xl text-ui-primary">
              Library
            </h1>

            <IconButton
              icon="add"
              label="New unlinked question"
              className="text-ui-primary!"
              onClick={(event) => startDraft(event.currentTarget)}
            />
          </PrototypeTitleRow>

          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <Button
              icon="copy"
              variant="ghost"
              size="compact"
              className="px-0! text-ui-primary!"
              onClick={(event) =>
                startDraft(event.currentTarget, { importing: true })
              }
            >
              Paste a ChatGPT answer
            </Button>

            <Button
              ref={historyButton}
              variant="ghost"
              size="compact"
              className="px-0! text-ui-primary!"
              icon="history"
              onClick={() =>
                setHistoryScroll(document.scrollingElement?.scrollTop ?? 0)
              }
            >
              Import Qaf chats
            </Button>
          </div>
        </div>
      )}

      {(library || libraryReturn) && !directView && historyOpen && (
        <div hidden={!library || Boolean(detail)}>
          <StudyHistoryForm
            key={shownEdition}
            onClose={closeHistory}
            questions={questions}
            onOpen={openLibraryQuestion}
            source={historySource}
            operations={operations}
            reload={reload}
          />
        </div>
      )}

      {draft && (
        <div
          hidden={Boolean(comparison)}
          onSubmitCapture={(event) =>
            editor.rememberSubmission(event.target, event.nativeEvent.submitter)
          }
        >
          <DraftForm form={editor.form} library={library} />
        </div>
      )}

      <QuestionComparison review={editor.review} />

      {!directView && (library || libraryReturn) && (
        <div hidden={!library || historyOpen || Boolean(draft || detail)}>
          <StudyQuestionList
            questions={questions}
            failed={loadFailed}
            headingRef={library ? notesHeading : null}
            onOpen={openLibraryQuestion}
          />

          {loadFailed && (
            <Button
              variant="outline"
              icon="retry"
              onClick={() => {
                notesHeading.current?.focus()
                void retry()
              }}
            >
              Retry questions
            </Button>
          )}
        </div>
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
        <QuestionDetail
          key={detail.id}
          menu={
            (library || directView) && (
              <PrototypePageMenu>
                <ReadingMenuLinks reading={reading} />
              </PrototypePageMenu>
            )
          }
          page={shownPage}
          accountId={accountId}
          detail={detail}
          questions={questions}
          comparing={Boolean(comparison?.openedId)}
          focusOnOpen={!draft || Boolean(comparison?.openedId)}
          mushaf={mushaf}
          showOriginalPage={directView || library}
          updateQuestion={updateQuestion}
          removalActions={removalActions}
          onFollowUp={
            draft
              ? undefined
              : (trigger) => startDraft(trigger, { parentId: detail.id })
          }
          onClose={openedId ? closeQuestion : undefined}
        />
      )}
    </>
  )
}
