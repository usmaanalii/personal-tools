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
  PrototypeTitleRow,
  PrototypeToolbarSlot,
} from '../src/app/prototype-layout'
import { PrototypeLogo } from '../src/app/prototype-logo'
import { z } from 'zod'
import { Button, DialogClose } from '@scratch-pages/ui'
import { useLayoutEffect, useRef, useState } from 'react'
import { getSignInHref } from '../src/app/account-location'
import { usePrototypeSession } from '../src/app/prototype-layout'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { MushafPage, validPage } from '../src/features/mushaf/mushaf-page'
import {
  LayoutSettings,
  type ReadingControls,
  useReadingControls,
} from '../src/features/mushaf/reading-controls'
import { layoutNames } from '../src/features/mushaf/reading-layout'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { useReadingEdition } from '../src/app/reading-settings'
import type { MushafSource } from '../src/features/mushaf/mushaf-source'
import { studyPath } from '@prototype/src/features/study/study-question-client'
import { UndoRemoval, useQuestionRemoval } from './questions/question-removal'
import { StudyQuestionList } from './study-question-list'
import { StudyRecallSession } from './recall/recall-session'
import { getVisibleStudyLocation } from '@prototype/src/features/study/study-mushaf-location'
import { type StudySelection, useStudyMushaf } from './mushaf/use-study-mushaf'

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
  const page = getStudyPage()
  const edition = useReadingEdition()
  const [initialSource] = useState(() => createEditionSource(edition))
  const accountStatus = session
    ? 'Quran Questions & Recall is unavailable.'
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
      <PrototypeTitleRow links={<StudyMenuLinks reading={reading} />}>
        <h1 className="m-0 flex items-center gap-2 font-ui-heading text-2xl font-bold">
          <PrototypeLogo name="library" className="size-9 shrink-0" />
          Quran Questions & Recall
        </h1>
      </PrototypeTitleRow>

      {session?.status === 'authenticated' && getAccessToken ? (
        <AccountStudy
          reading={reading}
          key={session.identity.id}
          accountId={session.identity.id}
          getAccessToken={getAccessToken}
          page={page}
          initialSource={initialSource}
        />
      ) : (
        <>
          <MushafPage
            number={page}
            assetBaseUrl={assetBaseUrl}
            reading={reading}
          />

          {accessNotice}
        </>
      )}
    </main>
  )
}

function StudyMenuLinks({ reading }: { readonly reading: ReadingControls }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <>
      <Button
        variant="ghost"
        icon="settings"
        className="justify-start! px-2! text-start font-semibold! text-inherit!"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        Reading settings
        <span className="ms-auto text-sm font-normal text-ui-muted">
          {layoutNames[reading.layout]}
        </span>
      </Button>

      {expanded && (
        <section
          aria-label="Reading settings"
          className="grid min-w-0 gap-3 pb-2"
        >
          <LayoutSettings controls={reading} />

          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </section>
      )}

      <PrototypeToolbarSlot />
    </>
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
  const recall =
    new URLSearchParams(window.location.search).get('view') === 'recall'
  const {
    questions,
    loadFailed,
    retry,
    sessionExpired,
    updateQuestion,
    removeFromCache,
    reload,
    operations,
  } = useStudyQuestions(accountId, getAccessToken)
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
  const mushaf = useStudyMushaf(
    initialPage,
    leaveLibrary,
    detailId,
    initialSource,
  )
  const {
    page,
    shownPage,
    shownEdition,
    visibleWords,
    alternate,
    selected,
    selectedAyah,
  } = mushaf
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

  function closeQuestion() {
    if (!open) return

    changeQuestion(undefined)
    mushaf.restoreSelection(open)
    const returnTarget = open.trigger.isConnected
      ? open.trigger
      : notesHeading.current
    returnTarget?.focus({ preventScroll: true })
    const scrolling = document.scrollingElement
    if (scrolling) scrolling.scrollTop = open.scrollTop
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
    <nav aria-label="Quran Questions & Recall" className="flex flex-wrap gap-3">
      <a
        href={`${studyPath}?page=${shownPage}`}
        aria-current={!recall && !library && !directView ? 'page' : undefined}
        className="min-h-11 py-2 text-ui-primary underline"
      >
        Reader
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
            reading={reading}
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

      {loadFailed && !directView && !library && (
        <Button variant="outline" onClick={() => void retry()}>
          Retry questions
        </Button>
      )}

      <StudyReader
        reading={reading}
        questions={questions}
        accountId={accountId}
        visible={!directView && !library && Boolean(questions || loadFailed)}
        mushaf={mushaf}
        editor={editor}
      />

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

      {library && !directView && !draft && (
        <StudyHistoryForm
          key={shownEdition}
          edition={shownEdition}
          operations={operations}
          reload={reload}
        />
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
        <QuestionDetail
          accountId={accountId}
          detail={detail}
          questions={questions}
          comparing={Boolean(comparison?.openedId)}
          mushaf={mushaf}
          showOriginalPage={directView || library}
          updateQuestion={updateQuestion}
          removalActions={removalActions}
          onFollowUp={
            draft
              ? undefined
              : (trigger) => startDraft(trigger, { parentId: detail.id })
          }
          onClose={open ? closeQuestion : undefined}
        />
      )}
    </>
  )
}
