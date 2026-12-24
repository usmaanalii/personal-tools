import { z } from 'zod'
import { Button } from '@scratch-pages/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getSignInHref } from '../src/app/account-location'
import { usePrototypeSession } from '../src/app/prototype-layout'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { MushafPage, validPage } from '../src/features/mushaf/mushaf-page'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import {
  createPrivateQuestions,
  type PrivateQuestion,
  type QuestionContent,
  type QuestionUpdate,
  studyPath,
  StudySessionExpiredError,
} from './private-questions'
import { StudyQuestionEditor } from './study-question-editor'
import { StudyQuestionList } from './study-question-list'
import { PrivateQuestionForm } from './private-question-form'

type OpenQuestion = {
  readonly id: string
  readonly trigger: HTMLAnchorElement
  readonly scrollTop: number
  readonly previousWord: PrivateQuestion['word']
  readonly previousAyah: string | undefined
}

function getStudyPage() {
  const page = Number(new URLSearchParams(window.location.search).get('page'))

  return validPage(page) ? page : 320
}

export default function PrivateStudy({
  getAccessToken,
}: {
  readonly getAccessToken: ((accountId: string) => Promise<string>) | undefined
}) {
  const session = usePrototypeSession()
  const page = getStudyPage()

  return (
    <main
      className={`${prototypeShellClassName} mx-auto grid max-w-xl gap-4 px-4 py-4 font-ui-body text-ui-foreground`}
    >
      <h1 className="m-0 font-ui-heading text-2xl font-bold">Study Library</h1>
      {session?.status === 'authenticated' && getAccessToken ? (
        <AccountStudy
          key={session.identity.id}
          accountId={session.identity.id}
          getAccessToken={getAccessToken}
          page={page}
        />
      ) : (
        <>
          <MushafPage number={page} />
          {session?.status === 'guest' ? (
            <a href={getSignInHref(new URL(window.location.href))}>
              Sign in to save private questions
            </a>
          ) : (
            <p role="status">
              {session ? 'Study Library is unavailable.' : 'Loading account…'}
            </p>
          )}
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
  const client = useMemo(
    () => createPrivateQuestions(accountId, () => getAccessToken(accountId)),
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
  const [page, setPage] = useState(initialPage)
  const [library, setLibrary] = useState(
    () => new URLSearchParams(window.location.search).get('view') === 'library',
  )
  const [questions, setQuestions] = useState<readonly PrivateQuestion[]>()
  const [removed, setRemoved] = useState<PrivateQuestion>()
  const [removalStatus, setRemovalStatus] = useState<
    'idle' | 'removing' | 'failed'
  >('idle')
  const [undoStatus, setUndoStatus] = useState<'idle' | 'restoring' | 'failed'>(
    'idle',
  )
  const undoButton = useRef<HTMLButtonElement>(null)
  const notesHeading = useRef<HTMLHeadingElement>(null)
  const [favouriteStatus, setFavouriteStatus] = useState<
    'idle' | 'saving' | 'failed'
  >('idle')
  const [loadFailed, setLoadFailed] = useState(false)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [draft, setDraft] = useState<{
    readonly id: string
    readonly word?: MushafWordActivation
    readonly trigger: HTMLButtonElement
  }>()
  const [selectedAyah, setSelectedAyah] = useState<string>()
  const [selected, setSelected] = useState<PrivateQuestion['word']>(null)
  const [open, setOpen] = useState<OpenQuestion>()
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const detailHeading = useRef<HTMLHeadingElement>(null)
  const pageHeading = useRef<HTMLHeadingElement>(null)
  const pendingPassageFocus = useRef<string | null>(null)
  const focusOriginalWord = useCallback(
    (reference: string, element: HTMLButtonElement | null) => {
      const target = pendingPassageFocus.current
      if (
        !element ||
        !target ||
        (reference !== target && !reference.startsWith(`${target}:`))
      )
        return

      pendingPassageFocus.current = null
      element.focus()
    },
    [],
  )
  const directQuestion = directView
    ? questions?.find(({ id }) => id === requestedQuestion)
    : undefined
  const detail = open
    ? questions?.find(({ id }) => id === open.id)
    : directQuestion
  const detailId = detail?.id

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    void client.list(controller.signal).then(
      (rows) => {
        if (!controller.signal.aborted) setQuestions(rows)
      },
      (error: unknown) => {
        if (controller.signal.aborted) return

        if (error instanceof StudySessionExpiredError) setSessionExpired(true)
        else setLoadFailed(true)
      },
    )

    return () => controller.abort()
  }, [client])

  useEffect(() => {
    if (detailId) detailHeading.current?.focus()
    setFavouriteStatus('idle')
    setRemovalStatus('idle')
  }, [detailId])

  useEffect(() => {
    if (removed) undoButton.current?.focus()
  }, [removed])

  async function saveQuestion(content: QuestionContent, wholeAayah: boolean) {
    const signal = lifetime.current?.signal
    if (!draft || !signal || saving) return

    const [surah, aayah] = draft.word?.ref.split(':').map(Number) ?? []
    setSaving(true)
    setSaveFailed(false)

    try {
      await client.save(
        {
          id: draft.id,
          ...content,
          page: draft.word ? page : null,
          edition: draft.word ? 'qul-1421h' : null,
          surah: surah ?? null,
          aayah: aayah ?? null,
          word: wholeAayah ? null : (draft.word?.ref ?? null),
        },
        signal,
      )
      const rows = await client.list(signal)
      if (signal.aborted) return

      setQuestions(rows)
      setLoadFailed(false)
      setDraft(undefined)
      if (wholeAayah && surah && aayah) {
        setSelected(null)
        setSelectedAyah(`${surah}:${aayah}`)
      }
      requestAnimationFrame(() => draft.trigger.focus())
    } catch (error) {
      if (signal.aborted) return

      if (error instanceof StudySessionExpiredError) setSessionExpired(true)
      else setSaveFailed(true)
    } finally {
      if (!signal.aborted) setSaving(false)
    }
  }

  async function updateQuestion(id: string, changes: QuestionUpdate) {
    const signal = lifetime.current?.signal
    if (!signal) throw new Error('Question unavailable.')

    try {
      const updated = await client.update(id, changes, signal)
      if (signal.aborted) return

      setQuestions((rows) =>
        rows?.map((row) => (row.id === id ? updated : row)),
      )
    } catch (error) {
      if (error instanceof StudySessionExpiredError && !signal.aborted)
        setSessionExpired(true)
      throw error
    }
  }

  async function toggleFavourite(question: PrivateQuestion) {
    setFavouriteStatus('saving')

    try {
      await updateQuestion(question.id, { favourite: !question.favourite })
      setFavouriteStatus('idle')
    } catch {
      setFavouriteStatus('failed')
    }
  }

  async function removeQuestion(question: PrivateQuestion) {
    const signal = lifetime.current?.signal
    if (!signal) return

    setRemovalStatus('removing')

    try {
      const deleted = await client.remove(question.id, signal)
      if (signal.aborted) return

      setQuestions((rows) => rows?.filter(({ id }) => id !== question.id))
      setRemoved(deleted ?? question)
      setUndoStatus('idle')
      setOpen(undefined)
      if (directView) {
        setDirectView(false)
        setLibrary(true)
      }
    } catch (error) {
      if (signal.aborted) return

      if (error instanceof StudySessionExpiredError) setSessionExpired(true)
      else setRemovalStatus('failed')
    }
  }

  async function undoRemoval() {
    const signal = lifetime.current?.signal
    if (!removed || !signal) return

    setUndoStatus('restoring')

    try {
      await client.save(removed, signal)
      const rows = await client.list(signal)
      if (signal.aborted) return

      setQuestions(rows)
      setRemoved(undefined)
      requestAnimationFrame(() => notesHeading.current?.focus())
    } catch (error) {
      if (signal.aborted) return

      if (error instanceof StudySessionExpiredError) setSessionExpired(true)
      else setUndoStatus('failed')
    }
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

  return (
    <>
      <nav aria-label="Study Library" className="flex flex-wrap gap-3">
        <a
          href={`${studyPath}?page=${page}`}
          aria-current={!library && !directView ? 'page' : undefined}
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
      </nav>
      {!directView && !library && (
        <div>
          <h2
            ref={pageHeading}
            tabIndex={-1}
            className="font-ui-heading text-lg font-semibold"
          >
            QUL 1421H · Page {page}
          </h2>
          <MushafPage
            number={page}
            arrowKeyNavigation
            highlightedWords={selected ? [selected] : []}
            highlightedAyah={selectedAyah}
            onWordElement={focusOriginalWord}
            onWordActivate={(word) => {
              if (saving) return

              setSelected(word.ref)
              setSelectedAyah(undefined)
              setDraft({ id: crypto.randomUUID(), word, trigger: word.trigger })
              setSaveFailed(false)
            }}
          />
        </div>
      )}
      {library && !directView && (
        <Button
          className="justify-self-start"
          disabled={Boolean(draft)}
          onClick={(event) => {
            setDraft({ id: crypto.randomUUID(), trigger: event.currentTarget })
            setSaveFailed(false)
          }}
        >
          New unlinked question
        </Button>
      )}
      {draft && (
        <PrivateQuestionForm
          key={draft.id}
          passage={
            draft.word && {
              reference: draft.word.ref.split(':').slice(0, 2).join(':'),
              word: draft.word.text,
            }
          }
          busy={saving}
          saveFailed={saveFailed}
          onSave={saveQuestion}
          onCancel={() => {
            setDraft(undefined)
            requestAnimationFrame(() => draft.trigger.focus())
          }}
        />
      )}
      {!directView && (
        <StudyQuestionList
          key={library ? 'library' : page}
          questions={
            library
              ? questions
              : questions?.filter((question) => question.page === page)
          }
          library={library}
          failed={loadFailed}
          headingRef={notesHeading}
          onOpen={(question, trigger) => {
            setOpen({
              id: question.id,
              trigger,
              scrollTop: document.scrollingElement?.scrollTop ?? 0,
              previousWord: open ? open.previousWord : selected,
              previousAyah: open ? open.previousAyah : selectedAyah,
            })
            setSelected(question.word)
            setSelectedAyah(
              !question.word && question.surah && question.aayah
                ? `${question.surah}:${question.aayah}`
                : undefined,
            )
          }}
        />
      )}
      {removed && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status">Question removed.</p>
          <Button
            variant="outline"
            ref={undoButton}
            disabled={undoStatus === 'restoring'}
            onClick={() => void undoRemoval()}
          >
            {undoStatus === 'restoring' ? 'Restoring…' : 'Undo removal'}
          </Button>
          {undoStatus === 'failed' && (
            <p role="alert">Could not restore question. Try again.</p>
          )}
        </div>
      )}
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
          className="rounded-ui-card border border-ui-border bg-ui-surface p-4"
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
          {detail.display_title && (
            <p className="wrap-anywhere" dir="auto">
              {detail.question}
            </p>
          )}
          <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
            {detail.answer ?? 'Unanswered'}
          </p>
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
          <Button
            variant="outline"
            aria-pressed={Boolean(detail.favourite)}
            disabled={favouriteStatus === 'saving'}
            onClick={() => void toggleFavourite(detail)}
          >
            Favourite
          </Button>
          {favouriteStatus === 'failed' && (
            <p role="alert">Could not change favourite. Try again.</p>
          )}
          <StudyQuestionEditor
            key={detail.id}
            question={detail}
            onUpdate={(changes) => updateQuestion(detail.id, changes)}
          />
          <Button
            variant="outline"
            disabled={removalStatus === 'removing'}
            onClick={() => void removeQuestion(detail)}
          >
            {removalStatus === 'removing'
              ? 'Removing…'
              : removalStatus === 'failed'
                ? 'Retry removal'
                : 'Remove question'}
          </Button>
          {removalStatus === 'failed' && (
            <p role="alert">Could not remove question. Try again.</p>
          )}
          {(directView || library) && detail.page !== null && (
            <Button
              variant="outline"
              onClick={() => {
                pendingPassageFocus.current =
                  detail.word ??
                  (detail.surah && detail.aayah
                    ? `${detail.surah}:${detail.aayah}`
                    : null)
                setPage(detail.page ?? initialPage)
                setSelected(detail.word)
                setSelectedAyah(
                  !detail.word && detail.surah && detail.aayah
                    ? `${detail.surah}:${detail.aayah}`
                    : undefined,
                )
                setDirectView(false)
                setLibrary(false)
                setOpen(undefined)
                if (!pendingPassageFocus.current)
                  requestAnimationFrame(() => pageHeading.current?.focus())
              }}
            >
              Open original Mushaf page
            </Button>
          )}
          {open && (
            <Button
              variant="outline"
              onClick={() => {
                setOpen(undefined)
                setSelected(open.previousWord)
                setSelectedAyah(open.previousAyah)
                const returnTarget = open.trigger.isConnected
                  ? open.trigger
                  : notesHeading.current
                returnTarget?.focus({ preventScroll: true })
                const scrolling = document.scrollingElement
                if (scrolling) scrolling.scrollTop = open.scrollTop
              }}
            >
              Close question
            </Button>
          )}
        </section>
      )}
    </>
  )
}
