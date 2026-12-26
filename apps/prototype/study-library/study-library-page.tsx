import { PrototypeTitleRow } from '../src/app/prototype-layout'
import { z } from 'zod'
import { Button, IconButton, Input } from '@scratch-pages/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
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
  StudyAnswerChangedError,
  StudySessionExpiredError,
} from './study-question-client'
import { StudyQuestionEditor } from './study-question-editor'
import { StudyAnswerSources, StudyQafEvidence } from './study-answer-sources'
import { StudyImportForm } from './study-import-form'
import { StudyVisualAnswer } from './study-visual-answer'
import { findRelatedQuestions } from './study-search'
import { StudyQuestionList } from './study-question-list'
import { StudyRecallSession } from './recall/recall-session'
import { StudyQuestionForm } from './study-question-form'
import { StudyPassageComparison } from './study-passage-comparison'
import { StudyMemoryMap } from './study-memory-map'
import { StudyTransitions } from './study-transitions'
import { StudyMistakes, type MistakeDraft } from './study-mistakes'
import {
  type CapturedStudyPassage,
  type StudyPassage,
  describeStudyLocation,
  formatPassage,
  getConfirmedPassages,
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

const revisionDateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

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
  const [removed, setRemoved] = useState<StudyQuestion>()
  const [removal, setRemoval] = useState<{
    readonly id: StudyQuestion['id']
    readonly status: 'removing' | 'failed'
  }>()
  const [undoStatus, setUndoStatus] = useState<'idle' | 'restoring' | 'failed'>(
    'idle',
  )
  const changingQuestions =
    removal?.status === 'removing' || undoStatus === 'restoring'
  const undoButton = useRef<HTMLButtonElement>(null)
  const notesHeading = useRef<HTMLHeadingElement>(null)
  const [favouriteStatus, setFavouriteStatus] = useState<
    'idle' | 'saving' | 'failed'
  >('idle')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [draft, setDraft] = useState<{
    readonly id: string
    readonly parentId?: string
    readonly importing?: boolean
    readonly word?: MushafWordActivation
    readonly origin?: {
      readonly page: number
      readonly edition: NonNullable<StudyQuestion['edition']>
    }
    readonly trigger: HTMLButtonElement
    readonly locations: readonly CapturedStudyPassage[]
  }>()
  const [addingLocation, setAddingLocation] = useState(false)
  const [logging, setLogging] = useState(false)
  const [mistake, setMistake] = useState<MistakeDraft>()
  const [mistakeReturn, setMistakeReturn] = useState<{
    readonly trigger: HTMLButtonElement
    readonly top: number
  }>()
  const [captureAayah, setCaptureAayah] = useState(false)
  const locationPageInput = useRef<HTMLInputElement>(null)
  const addLocationButton = useRef<HTMLButtonElement>(null)
  const [selectedAyah, setSelectedAyah] = useState<string>()
  const [selected, setSelected] = useState<StudyQuestion['word']>(null)
  const [open, setOpen] = useState<OpenQuestion>()
  const [libraryReturn, setLibraryReturn] = useState<OpenQuestion>()
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const [comparison, setComparison] = useState<{
    readonly content: QuestionContent
    readonly wholeAayah: boolean
    readonly importId: string | undefined
    readonly matches: ReturnType<typeof findRelatedQuestions>
    readonly lookupFailed: boolean
    readonly openedId?: string
  }>()
  const comparisonHeading = useRef<HTMLHeadingElement>(null)
  const comparisonTrigger = useRef<HTMLElement>(null)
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
  const openedId = comparison?.openedId ?? open?.id
  const detail = openedId
    ? questions?.find(({ id }) => id === openedId)
    : directQuestion
  const detailId = detail?.id
  const removalStatus =
    removal && removal.id === detailId ? removal.status : 'idle'
  const removalLabel = {
    removing: 'Removing…',
    failed: 'Retry removal',
    idle: 'Remove question',
  }[removalStatus]
  const parent = detail?.parent_id
    ? questions?.find(({ id }) => id === detail.parent_id)
    : undefined
  const followUps = detail
    ? questions?.filter(({ parent_id }) => parent_id === detail.id)
    : undefined
  const shownPage = alternate?.number ?? page
  const activeWord = alternate ? alternate.word : selected
  const alternateAyah = alternate?.word ? undefined : alternate?.aayah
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

    const originalChoice = foundationOrigin ? 'quran-com' : 'tarteel'

    if (choice === originalChoice) {
      setVisiblePage(undefined)
      setAlternate(foundationOrigin)
      setEditionStatus('idle')
      return
    }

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

  async function openFoundationPage(
    originalPage: number,
    reference: string,
    word: StudyQuestion['word'],
  ) {
    const controller = new AbortController()
    editionRequest.current = controller
    setOriginStatus('loading')

    try {
      const source = createQuranFoundationSource()
      const verified = await source.load(originalPage, controller.signal, false)
      controller.signal.throwIfAborted()

      const found = getReferencedWords(verified).some(({ ref }) =>
        word ? ref === word : getAayahReference(ref) === reference,
      )

      if (!found) throw new Error('Saved passage unavailable')

      const original = {
        source: withVerifiedPage(source, verified),
        number: originalPage,
        aayah: reference,
        word,
        wordMismatch: false,
        original: true,
      }

      setVisiblePage(verified)
      setAlternate(original)
      setFoundationOrigin(original)
      setPage(getQulPassagePage(word ?? `${reference}:1`))
      setOriginStatus('idle')

      return true
    } catch {
      if (!controller.signal.aborted) setOriginStatus('failed')

      return false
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
    const foundation = edition === 'foundation-1441h'

    if (
      foundation &&
      !(await openFoundationPage(originalPage, reference, word))
    )
      return

    if (!foundation && alternate) setVisiblePage(undefined)

    if (!foundation) {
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

  function openPassage(passage: StudyPassage) {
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
    setPage(getQulPassagePage(`${passage.surah}:${passage.start}:1`))
    setSelected(null)
    setSelectedAyah(aayah)
    editionRequest.current?.abort()
    setOriginStatus('idle')
    setAlternate(undefined)
    setFoundationOrigin(undefined)
    setEditionStatus('idle')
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

  useEffect(() => {
    if (removed && document.activeElement === document.body)
      undoButton.current?.focus()
  }, [removed])

  async function reviewQuestion(
    content: QuestionContent,
    wholeAayah: boolean,
    importId?: string,
  ) {
    if (!draft) return

    const trigger = document.activeElement
    const signal = lifetime.current?.signal
    if (!signal) return

    if (!questions) setSaving(true)

    let rows = questions
    try {
      rows ??= (await refetch({ throwOnError: true })).data
    } catch (error) {
      if (error instanceof StudySessionExpiredError && !signal.aborted) {
        setSessionExpired(true)
        return
      }
    } finally {
      if (!questions && !signal.aborted) setSaving(false)
    }

    if (signal.aborted) return

    const [surah, aayah] = draft.word?.ref.split(':').map(Number) ?? []
    const matches = findRelatedQuestions(
      {
        id: importId ?? draft.id,
        question: content.question,
        answer: content.answer,
        passages: [...draft.locations, ...(content.passages ?? [])],
        surah: surah ?? null,
        aayah: aayah ?? null,
      },
      rows ?? [],
    ).filter(({ id }) => id !== draft.parentId)
    if (rows && !matches.length) {
      await saveQuestion(content, wholeAayah, importId)
      return
    }

    comparisonTrigger.current = trigger instanceof HTMLElement ? trigger : null
    setComparison({
      content,
      wholeAayah,
      importId,
      matches,
      lookupFailed: !rows,
    })
    setSaveFailed(false)
    requestAnimationFrame(() => comparisonHeading.current?.focus())

    return 'review' as const
  }

  async function saveQuestion(
    content: QuestionContent,
    wholeAayah: boolean,
    importId?: string,
    parentId = draft?.parentId,
  ) {
    const signal = lifetime.current?.signal
    if (!draft || !signal || saving) return

    const [surah, aayah] = draft.word?.ref.split(':').map(Number) ?? []
    const passages = [...draft.locations, ...(content.passages ?? [])]
    setSaving(true)
    setSaveFailed(false)

    try {
      await client.save(
        {
          id: importId ?? draft.id,
          ...content,
          ...(parentId && { parent_id: parentId }),
          ...(passages.length > 0 && { passages }),
          page: draft.origin?.page ?? null,
          edition: draft.origin?.edition ?? null,
          surah: surah ?? null,
          aayah: aayah ?? null,
          word: wholeAayah ? null : (draft.word?.ref ?? null),
        },
        signal,
      )
      if (signal.aborted) return
      await refetch({ throwOnError: true })
      if (signal.aborted) return

      setDraft(undefined)
      setComparison(undefined)
      const highlightAayah =
        wholeAayah &&
        surah &&
        aayah &&
        draft.origin?.page === shownPage &&
        draft.origin.edition === shownEdition

      if (
        highlightAayah &&
        alternate &&
        draft.origin?.edition === alternate.source.edition
      ) {
        setAlternate(
          (current) =>
            current && {
              ...current,
              word: null,
              aayah: `${surah}:${aayah}`,
              wordMismatch: false,
            },
        )
      } else if (highlightAayah) {
        setSelected(null)
        setSelectedAyah(`${surah}:${aayah}`)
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

  function attachLocation(word: MushafWordActivation) {
    if (!draft) return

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

  async function removeQuestion(question: StudyQuestion) {
    const signal = lifetime.current?.signal
    if (!signal) return

    setRemoval({ id: question.id, status: 'removing' })

    try {
      const deleted = await client.remove(question.id, signal)
      if (signal.aborted) return

      queryClient.setQueryData(questionList.queryKey, (rows) =>
        rows?.filter(({ id }) => id !== question.id),
      )
      setRemoved(deleted)
      setRemoval(undefined)
      setUndoStatus('idle')
      setOpen((current) => (current?.id === question.id ? undefined : current))

      if (directView) {
        setDirectView(false)
        setLibrary(true)
      }

      if (!deleted) requestAnimationFrame(() => notesHeading.current?.focus())
    } catch (error) {
      if (signal.aborted) return

      if (error instanceof StudySessionExpiredError) setSessionExpired(true)
      else setRemoval({ id: question.id, status: 'failed' })
    }
  }

  async function undoRemoval() {
    const signal = lifetime.current?.signal
    if (!removed || !signal) return

    setUndoStatus('restoring')

    try {
      await client.save(removed, signal)
      if (signal.aborted) return
      await refetch({ throwOnError: true })
      if (signal.aborted) return

      setRemoved(undefined)
      setUndoStatus('idle')
      requestAnimationFrame(() => notesHeading.current?.focus())
    } catch (error) {
      if (signal.aborted) return

      if (error instanceof StudySessionExpiredError) setSessionExpired(true)
      else setUndoStatus('failed')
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
          <MushafSourceSelect
            studyEditions
            selectRef={sourceSelect}
            value={editionStatus === 'loading' ? otherChoice : shownChoice}
            onChange={(choice) => void changeEdition(choice)}
          />
          {alternate && !alternate.original && (
            <Button
              icon="back"
              size="compact"
              variant="ghost"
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
                icon="retry"
                size="compact"
                variant="ghost"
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
            onPageReady={setVisiblePage}
            arrowKeyNavigation
            highlightedWords={activeWord ? [activeWord] : []}
            highlightedAyah={alternate ? alternateAyah : selectedAyah}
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
      {library && !directView && (
        <Button
          icon="add"
          variant="ghost"
          size="compact"
          className="justify-self-start"
          disabled={Boolean(draft)}
          onClick={(event) => {
            setDraft({
              importing: true,
              id: crypto.randomUUID(),
              trigger: event.currentTarget,
              locations: [],
            })
            setSaveFailed(false)
          }}
        >
          Paste a ChatGPT answer
        </Button>
      )}
      {draft?.importing && (
        <div hidden={Boolean(comparison)}>
          <StudyImportForm
            busy={saving}
            saveFailed={saveFailed}
            onSave={(content, id) => reviewQuestion(content, false, id)}
            onCancel={() => {
              setDraft(undefined)
              requestAnimationFrame(() => draft.trigger.focus())
            }}
          />
        </div>
      )}
      {draft && !draft.importing && (
        <div hidden={Boolean(comparison)}>
          <StudyQuestionForm
            key={draft.id}
            followUp={Boolean(draft.parentId)}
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
                    onRemove: (key) => {
                      setDraft({
                        ...draft,
                        locations: draft.locations.filter(
                          (passage) => studyPassageKey(passage) !== key,
                        ),
                      })
                      addLocationButton.current?.focus()
                    },
                  }
                : undefined
            }
            onSave={reviewQuestion}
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
        </div>
      )}
      {comparison && (
        <section
          aria-label="Related questions"
          className="grid gap-2 rounded-ui-card border border-ui-border bg-ui-surface p-4"
        >
          <h2
            ref={comparisonHeading}
            tabIndex={-1}
            className="font-ui-heading text-lg font-semibold"
          >
            Related questions
          </h2>
          {!comparison.openedId && comparison.matches.length > 0 && (
            <ul className="grid gap-3">
              {comparison.matches.map((match) => (
                <li key={match.id}>
                  <p className="wrap-anywhere font-semibold" dir="auto">
                    {match.title}
                  </p>
                  <p className="wrap-anywhere" dir="auto">
                    {match.match}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      icon="read"
                      size="compact"
                      variant="ghost"
                      disabled={saving}
                      onClick={() =>
                        setComparison({ ...comparison, openedId: match.id })
                      }
                    >
                      Open existing
                    </Button>
                    <Button
                      icon="add"
                      size="compact"
                      variant="ghost"
                      disabled={saving}
                      onClick={() =>
                        void saveQuestion(
                          comparison.content,
                          comparison.wholeAayah,
                          comparison.importId,
                          match.id,
                        )
                      }
                    >
                      Add as follow-up
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {comparison.lookupFailed && (
            <p role="alert">
              Could not look up related questions. Your draft is still here.
            </p>
          )}
          {saveFailed && (
            <p role="alert">Could not save your question. Try again.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {!comparison.openedId && (
              <Button
                disabled={saving}
                onClick={() =>
                  void saveQuestion(
                    comparison.content,
                    comparison.wholeAayah,
                    comparison.importId,
                  )
                }
              >
                {comparison.lookupFailed
                  ? 'Save without comparison'
                  : 'Keep both'}
              </Button>
            )}
            <Button
              icon="back"
              size="compact"
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setComparison(undefined)
                setSaveFailed(false)
                requestAnimationFrame(() => comparisonTrigger.current?.focus())
              }}
            >
              Return to draft
            </Button>
          </div>
        </section>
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
            icon="undo"
            size="compact"
            variant="ghost"
            ref={undoButton}
            disabled={changingQuestions}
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
          {Boolean(detail.capture_details?.unlinked_references?.length) && (
            <ul aria-label="Unlinked references" className="grid gap-2">
              {detail.capture_details?.unlinked_references?.map(
                ({ reference, word, message }, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: Supplied references retain their captured order.
                  <li key={index}>
                    <bdi>{reference}</bdi>
                    {word && (
                      <>
                        {' '}
                        · <bdi lang="ar">{word}</bdi>
                      </>
                    )}{' '}
                    · {message}
                  </li>
                ),
              )}
            </ul>
          )}
          {Boolean(detail.passages?.length) && (
            <ul aria-label="Confirmed passages">
              {detail.passages?.map((passage) => (
                <li key={studyPassageKey(passage)}>
                  <Button
                    variant="outline"
                    aria-label={`Open passage ${formatPassage(passage)}${passage.location ? ` · ${describeStudyLocation(passage.location)}` : ''}`}
                    disabled={originStatus === 'loading'}
                    onClick={() => openPassage(passage)}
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
          <StudyPassageComparison
            key={`comparison:${detail.id}`}
            passages={getConfirmedPassages(detail)}
          />
          <StudyMemoryMap
            key={`map:${detail.id}`}
            accountId={accountId}
            question={detail}
            onOpen={openPassage}
          />
          {detail.answer?.trim() && (
            <StudyTransitions
              key={`transitions:${detail.id}`}
              accountId={accountId}
              questionId={detail.id}
            />
          )}
          {detail.answer_support?.quotation && (
            <section aria-label="Quotation">
              <h3 className="font-semibold">Quotation</h3>
              <blockquote
                className="mx-0 whitespace-pre-wrap wrap-anywhere"
                dir="auto"
              >
                {detail.answer_support.quotation}
              </blockquote>
            </section>
          )}
          <section aria-label="Analysis" id="study-analysis" tabIndex={-1}>
            {detail.answer_support && (
              <h3 className="font-semibold">Analysis</h3>
            )}
            <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
              {detail.answer ?? 'Unanswered'}
            </p>
          </section>
          {detail.answer_support?.memory_cue && (
            <section aria-label="Memory cue">
              <h3 className="font-semibold">Memory cue</h3>
              <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
                {detail.answer_support.memory_cue}
              </p>
            </section>
          )}
          {detail.capture_details?.blocks && (
            <StudyVisualAnswer blocks={detail.capture_details.blocks} />
          )}
          <StudyAnswerSources
            key={`sources-${detail.id}`}
            support={detail.answer_support}
            onUpdate={(support) =>
              updateQuestion(detail, { answer_support: support })
            }
          />
          {detail.capture_details && (
            <StudyQafEvidence works={detail.capture_details.qaf_works} />
          )}
          {Boolean(detail.archived_answers?.length) && (
            <details className="my-3">
              <summary className="min-h-11 cursor-pointer py-2">
                Superseded answers
              </summary>
              <ol aria-label="Superseded answers" className="grid gap-3">
                {detail.archived_answers?.map(({ answer, superseded_at }) => (
                  <li key={superseded_at}>
                    Superseded on{' '}
                    <time dateTime={superseded_at}>
                      {revisionDateFormat.format(new Date(superseded_at))}
                    </time>
                    <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
                      {answer}
                    </p>
                  </li>
                ))}
              </ol>
            </details>
          )}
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
          {parent && (
            <p>
              Parent question{' '}
              <a
                className="inline-block min-h-11 wrap-anywhere py-2 text-ui-primary underline"
                href={`${studyPath}?question=${parent.id}`}
              >
                <bdi>{parent.display_title ?? parent.question}</bdi>
              </a>
            </p>
          )}
          {Boolean(followUps?.length) && (
            <ul aria-label="Follow-up questions">
              {followUps?.map((child) => (
                <li key={child.id}>
                  <a
                    className="inline-block min-h-11 wrap-anywhere py-2 text-ui-primary underline"
                    href={`${studyPath}?question=${child.id}`}
                  >
                    <bdi>{child.display_title ?? child.question}</bdi>
                  </a>
                </li>
              ))}
            </ul>
          )}
          <fieldset
            aria-label="Question actions"
            className="mx-0 my-2 flex min-w-0 flex-wrap items-center gap-2 border-0 border-t border-solid border-ui-border p-0 pt-2 [&_form]:w-full"
          >
            <Button
              icon="add"
              variant="ghost"
              size="compact"
              disabled={Boolean(draft)}
              onClick={(event) => {
                setDraft({
                  id: crypto.randomUUID(),
                  parentId: detail.id,
                  trigger: event.currentTarget,
                  locations: [],
                })
                setSaveFailed(false)
              }}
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
          <Button
            icon={removalStatus === 'failed' ? 'retry' : undefined}
            variant="ghost"
            size="compact"
            disabled={changingQuestions}
            onClick={() => void removeQuestion(detail)}
          >
            {removalLabel}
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
            <IconButton
              icon="close"
              label="Close question"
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
            />
          )}
        </section>
      )}
    </>
  )
}
