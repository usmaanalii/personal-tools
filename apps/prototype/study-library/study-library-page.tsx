import { z } from 'zod'
import { Button, Input } from '@scratch-pages/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getSignInHref } from '../src/app/account-location'
import { usePrototypeSession } from '../src/app/prototype-layout'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { MushafPage, validPage } from '../src/features/mushaf/mushaf-page'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import type {
  MushafPageAssets,
  MushafSource,
} from '../src/features/mushaf/mushaf-source'
import {
  MushafSourceSelect,
  type MushafSourceChoice,
} from '../src/features/mushaf/mushaf-source-select'
import { createQuranFoundationSource } from '../src/features/mushaf/quran-foundation-source'
import { createQulSource, pageCount } from '../src/features/mushaf/mushaf-pages'
import { getQulPassagePage } from '../src/features/mushaf/qul-passage-page'
import {
  createStudyQuestionClient,
  type StudyQuestion,
  type QuestionContent,
  type QuestionUpdate,
  studyPath,
  StudySessionExpiredError,
} from './study-question-client'
import { StudyQuestionEditor } from './study-question-editor'
import { StudyQuestionList } from './study-question-list'
import { StudyQuestionForm } from './study-question-form'
import {
  type CapturedStudyPassage,
  describeStudyLocation,
  formatPassage,
  studyPassageKey,
} from './study-passages'
import {
  getAayahReference,
  getEditionWord,
  getReferencedWords,
  getStudyPassageWord,
  getVisibleStudyLocation,
  locateStudyAayah,
  withVerifiedPage,
} from './study-mushaf-location'

type AlternateMushaf = {
  readonly source: MushafSource
  readonly number: number
  readonly aayah: string | undefined
  readonly word: StudyQuestion['word']
  readonly wordMismatch: boolean
  readonly original?: boolean
}

type OpenQuestion = {
  readonly id: string
  readonly trigger: HTMLAnchorElement
  readonly scrollTop: number
  readonly previousWord: StudyQuestion['word']
  readonly previousAyah: string | undefined
  readonly previousAlternate?: AlternateMushaf | undefined
}

function getStudyPage() {
  const page = Number(new URLSearchParams(window.location.search).get('page'))

  return validPage(page) ? page : 320
}

export default function StudyLibraryPage({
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
  const [page, setPage] = useState(initialPage)
  const [visiblePage, setVisiblePage] = useState<MushafPageAssets>()
  const [alternate, setAlternate] = useState<AlternateMushaf>()
  const [foundationOrigin, setFoundationOrigin] = useState<AlternateMushaf>()
  const [editionStatus, setEditionStatus] = useState<
    'idle' | 'loading' | 'failed'
  >('idle')
  const editionRequest = useRef<AbortController>(null)
  const sourceSelect = useRef<HTMLSelectElement>(null)
  const [originStatus, setOriginStatus] = useState<
    'idle' | 'loading' | 'failed'
  >('idle')
  const [library, setLibrary] = useState(
    () => new URLSearchParams(window.location.search).get('view') === 'library',
  )
  const [questions, setQuestions] = useState<readonly StudyQuestion[]>()
  const [removed, setRemoved] = useState<StudyQuestion>()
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
    readonly origin?: {
      readonly page: number
      readonly edition: NonNullable<StudyQuestion['edition']>
    }
    readonly trigger: HTMLButtonElement
    readonly locations: readonly CapturedStudyPassage[]
  }>()
  const [addingLocation, setAddingLocation] = useState(false)
  const [captureAayah, setCaptureAayah] = useState(false)
  const locationPageInput = useRef<HTMLInputElement>(null)
  const addLocationButton = useRef<HTMLButtonElement>(null)
  const [selectedAyah, setSelectedAyah] = useState<string>()
  const [selected, setSelected] = useState<StudyQuestion['word']>(null)
  const [open, setOpen] = useState<OpenQuestion>()
  const [libraryReturn, setLibraryReturn] = useState<OpenQuestion>()
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const detailHeading = useRef<HTMLHeadingElement>(null)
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
  const shownPage = alternate?.number ?? page
  const shownEdition = alternate?.source.edition ?? 'qul-1421h'
  const shownChoice = shownEdition === 'qul-1421h' ? 'tarteel' : 'quran-com'
  const otherChoice = shownChoice === 'tarteel' ? 'quran-com' : 'tarteel'
  const otherEdition =
    shownChoice === 'tarteel' ? 'Quran Foundation 1441H' : 'QUL 1421H'
  const visibleWords =
    visiblePage?.number === shownPage ? getReferencedWords(visiblePage) : []

  useEffect(() => () => editionRequest.current?.abort(), [])

  async function changeEdition(choice: MushafSourceChoice) {
    editionRequest.current?.abort()
    setOriginStatus('idle')

    if (choice === shownChoice) {
      setEditionStatus('idle')
      return
    }

    if (choice === (foundationOrigin ? 'quran-com' : 'tarteel')) {
      setVisiblePage(undefined)
      setAlternate(foundationOrigin)
      setEditionStatus('idle')
      return
    }

    const activeWord = alternate ? alternate.word : selected
    const originalWord = visibleWords.find(({ ref }) => ref === activeWord)
    const startingReference = activeWord ?? visibleWords[0]?.ref
    const aayah =
      alternate?.aayah ??
      selectedAyah ??
      (startingReference && getAayahReference(startingReference))
    if (!aayah) {
      setEditionStatus('failed')
      return
    }

    const controller = new AbortController()
    editionRequest.current = controller
    setEditionStatus('loading')

    try {
      const source =
        choice === 'quran-com'
          ? createQuranFoundationSource()
          : createQulSource()
      const verified = await locateStudyAayah(
        source,
        choice === 'tarteel'
          ? getQulPassagePage(activeWord ?? `${aayah}:1`)
          : shownPage,
        aayah,
        controller.signal,
        choice === 'quran-com' ? originalWord?.ref : undefined,
      )
      controller.signal.throwIfAborted()
      const word = getEditionWord(verified, originalWord) ?? null
      setVisiblePage(verified)
      setAlternate({
        source: withVerifiedPage(source, verified),
        number: verified.number,
        aayah,
        word,
        wordMismatch: Boolean(activeWord && !word),
      })
      setEditionStatus('idle')
    } catch {
      if (!controller.signal.aborted) setEditionStatus('failed')
    }
  }

  async function openOriginalPage(
    question: Pick<
      StudyQuestion,
      'page' | 'edition' | 'surah' | 'aayah' | 'word'
    >,
  ) {
    const { page: originalPage, edition, surah, aayah, word } = question
    if (originalPage === null || surah === null || aayah === null) return

    editionRequest.current?.abort()
    setEditionStatus('idle')
    const reference = `${surah}:${aayah}`
    if (edition === 'foundation-1441h') {
      const controller = new AbortController()
      editionRequest.current = controller
      setOriginStatus('loading')

      try {
        const source = createQuranFoundationSource()
        const verified = await source.load(
          originalPage,
          controller.signal,
          false,
        )
        controller.signal.throwIfAborted()
        if (
          !getReferencedWords(verified).some(({ ref }) =>
            word ? ref === word : getAayahReference(ref) === reference,
          )
        )
          throw new Error('Saved passage unavailable')

        setVisiblePage(verified)
        const original = {
          source: withVerifiedPage(source, verified),
          number: originalPage,
          aayah: reference,
          word,
          wordMismatch: false,
          original: true,
        }
        setAlternate(original)
        setFoundationOrigin(original)
        setPage(getQulPassagePage(word ?? `${surah}:${aayah}:1`))
        setOriginStatus('idle')
      } catch {
        if (!controller.signal.aborted) setOriginStatus('failed')
        return
      }
    } else {
      if (alternate) setVisiblePage(undefined)
      setAlternate(undefined)
      setFoundationOrigin(undefined)
      setPage(originalPage)
      setOriginStatus('idle')
    }

    pendingPassageFocus.current = word ?? reference
    setSelected(word)
    setSelectedAyah(word ? undefined : reference)
    setDirectView(false)
    leaveLibrary()
  }

  function leaveLibrary() {
    if (library && open) setLibraryReturn(open)
    setLibrary(false)
    setOpen(undefined)
  }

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
    const passages = [...draft.locations, ...(content.passages ?? [])]
    setSaving(true)
    setSaveFailed(false)

    try {
      await client.save(
        {
          id: draft.id,
          ...content,
          ...(passages.length > 0 && { passages }),
          page: draft.origin?.page ?? null,
          edition: draft.origin?.edition ?? null,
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
      if (
        wholeAayah &&
        surah &&
        aayah &&
        draft.origin?.page === shownPage &&
        draft.origin.edition === shownEdition
      ) {
        if (alternate && draft.origin?.edition === alternate.source.edition) {
          setAlternate(
            (current) =>
              current && {
                ...current,
                word: null,
                aayah: `${surah}:${aayah}`,
                wordMismatch: false,
              },
          )
        } else {
          setSelected(null)
          setSelectedAyah(`${surah}:${aayah}`)
        }
      }
      setAddingLocation(false)
      requestAnimationFrame(() =>
        (draft.trigger.isConnected
          ? draft.trigger
          : sourceSelect.current
        )?.focus(),
      )
    } catch (error) {
      if (signal.aborted) return

      if (error instanceof StudySessionExpiredError) setSessionExpired(true)
      else setSaveFailed(true)
    } finally {
      if (!signal.aborted) setSaving(false)
    }
  }

  function changeCapturePage(number: number) {
    if (
      !validPage(number) ||
      number > (alternate?.source.pageCount ?? pageCount) ||
      number === shownPage
    )
      return

    editionRequest.current?.abort()
    setEditionStatus('idle')
    setOriginStatus('idle')
    setVisiblePage(undefined)
    if (alternate) {
      setAlternate({
        ...alternate,
        number,
        aayah: undefined,
        word: null,
        wordMismatch: false,
        original: false,
      })
    } else {
      setSelected(null)
      setSelectedAyah(undefined)
      setPage(number)
    }
  }

  function captureWord(word: MushafWordActivation) {
    if (saving || (draft && saveFailed)) return

    if (draft) {
      if (!addingLocation) return

      const [surah = 0, aayah = 0, occurrence = 0] = word.ref
        .split(':')
        .map(Number)
      const passage: CapturedStudyPassage = {
        surah,
        start: aayah,
        end: aayah,
        location: {
          edition: shownEdition,
          page: shownPage,
          ...(captureAayah ? {} : { occurrence }),
        },
      }
      const alreadyAttached =
        draft.word?.ref === word.ref &&
        draft.origin?.edition === shownEdition &&
        draft.origin.page === shownPage
      if (
        !alreadyAttached &&
        !draft.locations.some(
          (location) => studyPassageKey(location) === studyPassageKey(passage),
        )
      ) {
        setDraft({ ...draft, locations: [...draft.locations, passage] })
      }
      setAddingLocation(false)
      requestAnimationFrame(() => addLocationButton.current?.focus())
    } else {
      setSaveFailed(false)
      setDraft({
        id: crypto.randomUUID(),
        word,
        trigger: word.trigger,
        origin: { page: shownPage, edition: shownEdition },
        locations: [],
      })
    }

    if (alternate) {
      setAlternate({
        ...alternate,
        word: word.ref,
        aayah: getAayahReference(word.ref),
        wordMismatch: false,
      })
    } else {
      setSelected(word.ref)
      setSelectedAyah(undefined)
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

  async function toggleFavourite(question: StudyQuestion) {
    setFavouriteStatus('saving')

    try {
      await updateQuestion(question.id, { favourite: !question.favourite })
      setFavouriteStatus('idle')
    } catch {
      setFavouriteStatus('failed')
    }
  }

  async function removeQuestion(question: StudyQuestion) {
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
      {!library && libraryReturn && (
        <Button
          variant="outline"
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
          <MushafSourceSelect
            studyEditions
            selectRef={sourceSelect}
            value={editionStatus === 'loading' ? otherChoice : shownChoice}
            onChange={(choice) => void changeEdition(choice)}
          />
          {alternate && !alternate.original && (
            <Button
              variant="outline"
              onClick={() => {
                void changeEdition(foundationOrigin ? 'quran-com' : 'tarteel')
                sourceSelect.current?.focus()
              }}
            >
              Return to original study page
            </Button>
          )}
          {editionStatus === 'loading' && (
            <p role="status">Finding this passage in {otherEdition}…</p>
          )}
          {editionStatus === 'failed' && (
            <div>
              <p role="alert">
                Could not verify this passage in {otherEdition}.
              </p>
              <Button
                variant="outline"
                onClick={() => void changeEdition(otherChoice)}
              >
                Retry edition switch
              </Button>
            </div>
          )}
          {alternate?.wordMismatch && (
            <p role="status">
              Showing aayah <bdi>{alternate.aayah}</bdi>. The exact word could
              not be verified in this edition.
            </p>
          )}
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
          <MushafPage
            number={shownPage}
            source={alternate?.source}
            onPageReady={setVisiblePage}
            arrowKeyNavigation
            highlightedWords={
              alternate
                ? alternate.word
                  ? [alternate.word]
                  : []
                : selected
                  ? [selected]
                  : []
            }
            highlightedAyah={
              alternate
                ? alternate.word
                  ? undefined
                  : alternate.aayah
                : selectedAyah
            }
            onWordElement={focusOriginalWord}
            onWordActivate={captureWord}
          />
        </div>
      )}
      {library && !directView && (
        <Button
          className="justify-self-start"
          disabled={Boolean(draft)}
          onClick={(event) => {
            setDraft({
              id: crypto.randomUUID(),
              trigger: event.currentTarget,
              locations: [],
            })
            setSaveFailed(false)
          }}
        >
          New unlinked question
        </Button>
      )}
      {draft && (
        <StudyQuestionForm
          key={draft.id}
          passage={
            draft.word && {
              reference: draft.word.ref.split(':').slice(0, 2).join(':'),
              word: draft.word.text,
            }
          }
          busy={saving}
          saveFailed={saveFailed}
          locationPicker={
            draft.origin && !library
              ? {
                  locations: draft.locations,
                  active: addingLocation,
                  buttonRef: addLocationButton,
                  onToggle: () => {
                    setAddingLocation(!addingLocation)
                    if (!addingLocation) {
                      setCaptureAayah(false)
                      requestAnimationFrame(() =>
                        locationPageInput.current?.focus(),
                      )
                    }
                  },
                  onRemove: (key) =>
                    setDraft({
                      ...draft,
                      locations: draft.locations.filter(
                        (passage) => studyPassageKey(passage) !== key,
                      ),
                    }),
                }
              : undefined
          }
          onSave={saveQuestion}
          onCancel={() => {
            setDraft(undefined)
            setAddingLocation(false)
            requestAnimationFrame(() =>
              (draft.trigger.isConnected
                ? draft.trigger
                : sourceSelect.current
              )?.focus(),
            )
          }}
        />
      )}
      {!directView && (library || libraryReturn) && (
        <div hidden={!library}>
          <StudyQuestionList
            questions={questions}
            library
            failed={loadFailed}
            headingRef={library ? notesHeading : null}
            onOpen={(question, trigger) =>
              setOpen({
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
            setOpen({
              id: question.id,
              trigger,
              scrollTop: document.scrollingElement?.scrollTop ?? 0,
              previousWord: open ? open.previousWord : selected,
              previousAyah: open ? open.previousAyah : selectedAyah,
              previousAlternate: open?.previousAlternate ?? alternate,
            })
            const location = getVisibleStudyLocation(
              question,
              visibleWords,
              shownEdition,
            )
            if (!location) return

            const word = location.word
            if (alternate) {
              setAlternate({
                ...alternate,
                word,
                aayah: location.aayah,
                wordMismatch: Boolean(
                  question.word &&
                    getAayahReference(question.word) === location.aayah &&
                    !word,
                ),
              })
            } else {
              setSelected(word)
              setSelectedAyah(word ? undefined : location.aayah)
            }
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
          {Boolean(detail.passages?.length) && (
            <ul aria-label="Confirmed passages">
              {detail.passages?.map((passage) => (
                <li key={studyPassageKey(passage)}>
                  <Button
                    variant="outline"
                    aria-label={`Open passage ${formatPassage(passage)}${passage.location ? ` · ${describeStudyLocation(passage.location)}` : ''}`}
                    disabled={originStatus === 'loading'}
                    onClick={() => {
                      if (passage.location) {
                        void openOriginalPage({
                          page: passage.location.page,
                          edition: passage.location.edition,
                          surah: passage.surah,
                          aayah: passage.start,
                          word: getStudyPassageWord(passage),
                        })
                        return
                      }
                      const aayah = `${passage.surah}:${passage.start}`
                      pendingPassageFocus.current = aayah
                      setPage(
                        getQulPassagePage(
                          `${passage.surah}:${passage.start}:1`,
                        ),
                      )
                      setSelected(null)
                      setSelectedAyah(aayah)
                      editionRequest.current?.abort()
                      setAlternate(undefined)
                      setFoundationOrigin(undefined)
                      setEditionStatus('idle')
                      setDirectView(false)
                      leaveLibrary()
                    }}
                  >
                    <bdi>{formatPassage(passage)}</bdi>
                    {passage.location && (
                      <span> · {describeStudyLocation(passage.location)}</span>
                    )}
                  </Button>
                </li>
              ))}
            </ul>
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
            <Button
              variant="outline"
              onClick={() => {
                setOpen(undefined)
                setSelected(open.previousWord)
                setSelectedAyah(open.previousAyah)
                if (
                  alternate?.number === open.previousAlternate?.number &&
                  open.previousAlternate
                )
                  setAlternate(open.previousAlternate)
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
