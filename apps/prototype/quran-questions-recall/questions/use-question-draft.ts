import { type RefObject, useLayoutEffect, useRef, useState } from 'react'
import type { MushafWordActivation } from '@prototype/src/features/mushaf/mushaf-page'
import type { useStudyMushaf } from '../mushaf/use-study-mushaf'
import {
  type createStudyQuestionClient,
  type QuestionContent,
  type StudyQuestion,
  StudySessionExpiredError,
} from '@prototype/src/features/study/study-question-client'
import {
  type CapturedStudyPassage,
  studyPassageKey,
} from '@prototype/src/features/study/study-passages'
import { findRelatedQuestions } from '../study-search'
import type { EditorLocation } from './location-picker'
import { saveImportedQuestion } from '../../src/features/study/import-attempt'

export type DraftComparison = {
  readonly content: QuestionContent
  readonly wholeAayah: boolean
  readonly importId: string | undefined
  readonly matches: ReturnType<typeof findRelatedQuestions>
  readonly lookupFailed: boolean
  readonly openedId?: StudyQuestion['id']
}

export function useQuestionDraft({
  onStartDraft,
  comparison,
  setComparison,
  client,
  lifetime,
  questions,
  reload,
  onExpired,
  mushaf,
}: {
  readonly onStartDraft: () => void
  readonly comparison: DraftComparison | undefined
  readonly setComparison: (value: DraftComparison | undefined) => void
  readonly client: Pick<ReturnType<typeof createStudyQuestionClient>, 'save'>
  readonly lifetime: RefObject<AbortController | null>
  readonly questions: readonly StudyQuestion[] | undefined
  readonly reload: () => Promise<readonly StudyQuestion[] | undefined>
  readonly onExpired: () => void
  readonly mushaf: Pick<
    ReturnType<typeof useStudyMushaf>,
    | 'shownEdition'
    | 'shownPage'
    | 'highlightAayah'
    | 'highlightWord'
    | 'openOriginalPage'
    | 'pageHeading'
    | 'visibleWords'
  >
}) {
  const { shownEdition, shownPage } = mushaf
  const [draft, setDraft] = useState<{
    readonly id: string
    readonly parentId?: string
    readonly importing?: boolean
    readonly word?: MushafWordActivation
    readonly origin?: {
      readonly page: number
      readonly edition: NonNullable<StudyQuestion['edition']>
      readonly words: typeof mushaf.visibleWords
    }
    readonly trigger: HTMLButtonElement
    readonly locations: readonly EditorLocation[]
  }>()
  const [addingLocation, setAddingLocation] = useState(false)
  const [captureAayah, setCaptureAayah] = useState(false)
  const locationPageInput = useRef<HTMLInputElement>(null)
  const addLocationButton = useRef<HTMLButtonElement>(null)
  const [saving, setSaving] = useState(false)
  const [saveFailure, setSaveFailure] = useState<{
    readonly diagnostic?: Awaited<ReturnType<typeof saveImportedQuestion>>
  }>()
  const saveFailed = Boolean(saveFailure)
  const comparisonHeading = useRef<HTMLHeadingElement>(null)
  const comparisonTrigger = useRef<HTMLElement>(null)
  const comparisonOpen = Boolean(comparison)

  useLayoutEffect(() => {
    if (!comparisonOpen) return

    const active = document.activeElement

    if (active === document.body || active === comparisonTrigger.current)
      comparisonHeading.current?.focus()
  }, [comparisonOpen])

  function startDraft(
    trigger: HTMLButtonElement,
    options: {
      readonly parentId?: StudyQuestion['id']
      readonly importing?: boolean
      readonly word?: MushafWordActivation
    } = {},
  ) {
    onStartDraft()
    setSaveFailure(undefined)
    setDraft({
      id: crypto.randomUUID(),
      trigger,
      locations: [],
      ...options,
      ...(options.word && {
        origin: {
          page: shownPage,
          edition: shownEdition,
          words: mushaf.visibleWords,
        },
      }),
    })
  }

  function closeDraft() {
    finishDraft(false)
  }

  function finishDraft(wholeAayah: boolean) {
    if (!draft) return

    comparisonTrigger.current = null
    setDraft(undefined)

    setAddingLocation(false)

    if (draft.word && draft.origin && draft.origin.page !== shownPage) {
      const [surah, aayah] = draft.word.ref.split(':').map(Number)

      void mushaf.openOriginalPage({
        page: draft.origin.page,
        edition: draft.origin.edition,
        surah: surah ?? null,
        aayah: aayah ?? null,
        word: wholeAayah ? null : draft.word.ref,
      })
      return
    }

    if (draft.word && !wholeAayah) mushaf.highlightWord(draft.word.ref)

    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return

      const target = draft.trigger.isConnected
        ? draft.trigger
        : mushaf.pageHeading.current
      target?.focus()
    })
  }

  async function reviewQuestion(
    content: QuestionContent,
    wholeAayah: boolean,
    importId?: string,
  ) {
    if (!draft) return

    const signal = lifetime.current?.signal
    if (!signal) return

    if (!questions) setSaving(true)

    let rows = questions
    try {
      rows ??= await reload()
    } catch (error) {
      if (error instanceof StudySessionExpiredError && !signal.aborted) {
        onExpired()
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
        passages: [
          ...draft.locations.map((item) => item.passage),
          ...(content.passages ?? []),
        ],
        surah: surah ?? null,
        aayah: aayah ?? null,
      },
      rows ?? [],
    ).filter(({ id }) => id !== draft.parentId)
    if (rows && !matches.length) {
      await saveQuestion(content, wholeAayah, importId)
      return
    }

    setComparison({
      content,
      wholeAayah,
      importId,
      matches,
      lookupFailed: !rows,
    })
    setSaveFailure(undefined)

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
    const passages = [
      ...draft.locations.map((item) => item.passage),
      ...(content.passages ?? []),
    ]
    setSaving(true)
    setSaveFailure(undefined)

    try {
      const question = {
        id: importId ?? draft.id,
        ...content,
        ...(parentId && { parent_id: parentId }),
        ...(passages.length > 0 && { passages }),
        page: draft.origin?.page ?? null,
        edition: draft.origin?.edition ?? null,
        surah: surah ?? null,
        aayah: aayah ?? null,
        word: wholeAayah ? null : (draft.word?.ref ?? null),
      }

      const diagnostic = importId
        ? await saveImportedQuestion(client, question, signal)
        : await client.save(question, signal)

      if (signal.aborted) return
      if (diagnostic) {
        setSaveFailure({ diagnostic })
        return
      }

      await reload()
      if (signal.aborted) return

      finishDraft(wholeAayah)
      setComparison(undefined)
      const highlightAayah =
        wholeAayah &&
        surah &&
        aayah &&
        draft.origin?.page === shownPage &&
        draft.origin.edition === shownEdition

      if (highlightAayah) mushaf.highlightAayah(`${surah}:${aayah}`)
    } catch (error) {
      if (signal.aborted) return

      if (error instanceof StudySessionExpiredError) onExpired()
      else setSaveFailure({})
    } finally {
      if (!signal.aborted) setSaving(false)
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
    if (!alreadyAttached) addLocation({ passage, words: mushaf.visibleWords })

    setAddingLocation(false)
    requestAnimationFrame(() => addLocationButton.current?.focus())
  }

  function addLocation(item: EditorLocation) {
    if (
      !draft ||
      draft.locations.some(
        ({ passage }) =>
          studyPassageKey(passage) === studyPassageKey(item.passage),
      )
    )
      return

    setDraft({ ...draft, locations: [...draft.locations, item] })
  }

  function returnToDraft() {
    setComparison(undefined)
    setSaveFailure(undefined)

    requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        comparisonTrigger.current?.focus()
    })
  }

  function saveComparedQuestion(parentId?: StudyQuestion['id']) {
    if (!comparison) return

    void saveQuestion(
      comparison.content,
      comparison.wholeAayah,
      comparison.importId,
      parentId,
    )
  }

  function openMatch(openedId: StudyQuestion['id']) {
    if (comparison) setComparison({ ...comparison, openedId })
  }

  function toggleLocation() {
    setAddingLocation(!addingLocation)
    if (addingLocation) return

    setCaptureAayah(false)
    requestAnimationFrame(() => locationPageInput.current?.focus())
  }

  function removeLocation(key: string) {
    if (!draft) return

    setDraft({
      ...draft,
      locations: draft.locations.filter(
        ({ passage }) => studyPassageKey(passage) !== key,
      ),
    })
    addLocationButton.current?.focus()
  }

  return {
    draft,
    rememberSubmission(form: HTMLFormElement, submitter: HTMLElement | null) {
      const active = document.activeElement

      comparisonTrigger.current =
        active instanceof HTMLElement && form.contains(active)
          ? active
          : submitter
    },
    saving,
    saveFailed,
    startDraft,
    attachLocation,
    addingLocation,
    captureAayah,
    setCaptureAayah,
    locationPageInput,
    form: {
      draft,
      saving,
      saveFailed,
      saveDiagnostic: comparison ? undefined : saveFailure?.diagnostic,
      clearSaveError: () => setSaveFailure(undefined),
      reviewQuestion,
      closeDraft,
      addingLocation,
      addLocationButton,
      addLocation,
      shownEdition,
      toggleLocation,
      removeLocation,
    },
    review: {
      comparison,
      comparisonHeading,
      saving,
      saveFailed,
      saveDiagnostic: saveFailure?.diagnostic,
      openMatch,
      saveComparedQuestion,
      returnToDraft,
    },
  }
}
