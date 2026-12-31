import { useCallback, useEffect, useRef, useState } from 'react'
import { validPage } from '../../src/features/mushaf/mushaf-page'
import { defaultQulEdition } from '../../src/features/mushaf/mushaf-source'
import type {
  MushafPageAssets,
  MushafSource,
} from '../../src/features/mushaf/mushaf-source'
import { createEditionSource } from '../../src/features/mushaf/edition-source'
import { pageCount } from '../../src/features/mushaf/mushaf-pages'
import { getQulPassagePage } from '../../src/features/mushaf/qul-passage-page'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import type { StudyPassage } from '@prototype/src/features/study/study-passages'
import type { Observation } from '../study-mistakes'
import {
  getAayahReference,
  getPassagePages,
  getReferencedWords,
  getStudyPassageWord,
  getVisibleStudyLocation,
  withVerifiedPage,
} from '@prototype/src/features/study/study-mushaf-location'

type AlternateMushaf = {
  readonly source: MushafSource
  readonly number: number
  readonly aayah: string | undefined
  readonly word: StudyQuestion['word']
  readonly wordMismatch: boolean
  readonly original?: boolean
}

export type StudySelection = {
  readonly previousWord: StudyQuestion['word']
  readonly previousAyah: string | undefined
  readonly previousAlternate?: AlternateMushaf | undefined
}

export function useStudyMushaf(
  initialPage: number,
  leaveLibrary: () => void,
  questionId: StudyQuestion['id'] | undefined,
  initialSource?: MushafSource,
) {
  const [page, setPage] = useState(initialPage)
  const [visiblePage, setVisiblePage] = useState<MushafPageAssets>()
  const [originalSource, setOriginalSource] = useState<
    AlternateMushaf | undefined
  >(
    () =>
      initialSource && {
        source: initialSource,
        number: initialPage,
        aayah: undefined,
        word: null,
        wordMismatch: false,
        original: true,
      },
  )
  const [alternate, setAlternate] = useState(originalSource)
  const editionRequest = useRef<AbortController>(null)
  const originQuestion = useRef<StudyQuestion['id'] | undefined>(undefined)
  const pageHeading = useRef<HTMLHeadingElement>(null)
  const [originStatus, setOriginStatus] = useState<
    'idle' | 'loading' | 'failed'
  >('idle')
  const [selectedAyah, setSelectedAyah] = useState<string>()
  const [selected, setSelected] = useState<StudyQuestion['word']>(null)
  const pendingPassageFocus = useRef<string | null>(null)
  const focusOriginalWord = useCallback(
    (
      reference: string,
      element: HTMLButtonElement | null,
      pageHeading?: HTMLHeadingElement | null,
    ) => {
      const target = pendingPassageFocus.current
      if (
        !element ||
        !target ||
        (reference !== target && !reference.startsWith(`${target}:`))
      )
        return

      pendingPassageFocus.current = null
      element.focus({ preventScroll: Boolean(pageHeading) })

      if (!pageHeading) return

      pageHeading.scrollIntoView({ block: 'start' })

      const sheet = element.closest('section') ?? element
      const bounds = sheet.getBoundingClientRect()

      if (bounds.bottom <= window.innerHeight) return

      const targetElement =
        bounds.height <= window.innerHeight ? sheet : element

      targetElement.scrollIntoView({ block: 'center' })
    },
    [],
  )
  const shownPage = alternate?.number ?? page
  const activeWord = alternate ? alternate.word : selected
  const alternateAyah = alternate?.word ? undefined : alternate?.aayah
  const shownEdition = alternate?.source.edition ?? defaultQulEdition
  const visibleWords =
    visiblePage?.number === shownPage ? getReferencedWords(visiblePage) : []

  useEffect(() => () => editionRequest.current?.abort(), [])

  function cancelPageRequest() {
    editionRequest.current?.abort()
    originQuestion.current = undefined
    setOriginStatus('idle')
  }

  function cancelQuestionPage(id: StudyQuestion['id']) {
    if (originQuestion.current === id) cancelPageRequest()
  }

  function returnToOriginal() {
    cancelPageRequest()
    setVisiblePage(undefined)
    setAlternate(originalSource)
    pageHeading.current?.focus()
  }

  async function openEditionPage(
    edition: MushafSource['edition'],
    location: number | StudyPassage,
    reference: string,
    word: StudyQuestion['word'],
  ) {
    const controller = new AbortController()
    editionRequest.current = controller
    originQuestion.current = questionId
    setOriginStatus('loading')

    try {
      const source = createEditionSource(edition)
      const originalPage =
        typeof location === 'number'
          ? location
          : (await getPassagePages(source, location, controller.signal))[0]

      if (!originalPage) throw new Error('Missing passage')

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
      setOriginalSource(original)
      setPage(getQulPassagePage(word ?? `${reference}:1`))
      originQuestion.current = undefined
      setOriginStatus('idle')

      return true
    } catch {
      if (!controller.signal.aborted) setOriginStatus('failed')

      return false
    }
  }

  async function openRecordedWord(item: Observation) {
    cancelPageRequest()
    const { edition, page: number, word } = item
    const visible =
      shownEdition === edition &&
      shownPage === number &&
      visibleWords.some(({ ref }) => ref === word)

    if (visible) highlightWord(word)
    else if (
      !(await openEditionPage(edition, number, getAayahReference(word), word))
    )
      return

    pendingPassageFocus.current = word
    leaveLibrary()
  }

  async function openOriginalPage(
    question: Pick<
      StudyQuestion,
      'page' | 'edition' | 'surah' | 'aayah' | 'word'
    >,
  ) {
    const { page: originalPage, edition, surah, aayah, word } = question
    if (originalPage === null || surah === null || aayah === null) return

    cancelPageRequest()
    const reference = `${surah}:${aayah}`
    if (
      edition &&
      edition !== defaultQulEdition &&
      !(await openEditionPage(edition, originalPage, reference, word))
    )
      return

    if ((!edition || edition === defaultQulEdition) && alternate)
      setVisiblePage(undefined)

    if (!edition || edition === defaultQulEdition) {
      setAlternate(undefined)
      setOriginalSource(undefined)
      setPage(originalPage)
    }

    pendingPassageFocus.current = word ?? reference
    setSelected(word)
    setSelectedAyah(word ? undefined : reference)
    leaveLibrary()
  }

  async function openPassage(passage: StudyPassage) {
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
    cancelPageRequest()

    const edition = initialSource?.edition ?? defaultQulEdition

    if (
      edition !== defaultQulEdition &&
      !(await openEditionPage(edition, passage, aayah, null))
    )
      return

    if (edition === defaultQulEdition) {
      setPage(getQulPassagePage(`${passage.surah}:${passage.start}:1`))
      setAlternate(undefined)
      setOriginalSource(undefined)
    }

    pendingPassageFocus.current = aayah
    setSelected(null)
    setSelectedAyah(aayah)
    leaveLibrary()
  }

  function changePage(number: number, purpose: 'reading' | 'capture') {
    if (
      !validPage(number) ||
      number > (alternate?.source.pageCount ?? pageCount) ||
      number === shownPage
    )
      return

    cancelPageRequest()
    setVisiblePage(undefined)
    const next = alternate && {
      ...alternate,
      number,
      aayah: undefined,
      word: null,
      wordMismatch: false,
      original: purpose === 'reading',
    }

    setAlternate(next)

    if (purpose === 'reading') setOriginalSource(next)

    if (!alternate || purpose === 'reading') {
      setSelected(null)
      setSelectedAyah(undefined)
      setPage(number)
    }
  }

  function highlightWord(ref: NonNullable<StudyQuestion['word']>) {
    if (!alternate) {
      setSelected(ref)
      setSelectedAyah(undefined)
      return
    }

    setAlternate({
      ...alternate,
      word: ref,
      aayah: getAayahReference(ref),
      wordMismatch: false,
    })
  }

  function highlightAayah(aayah: string) {
    if (!alternate) {
      setSelected(null)
      setSelectedAyah(aayah)
      return
    }

    setAlternate(
      (current) =>
        current && { ...current, word: null, aayah, wordMismatch: false },
    )
  }

  function highlightQuestion(question: StudyQuestion) {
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

      return
    }

    setSelected(word)
    setSelectedAyah(word ? undefined : location.aayah)
  }

  function restoreSelection({
    previousWord,
    previousAyah,
    previousAlternate,
  }: StudySelection) {
    setSelected(previousWord)
    setSelectedAyah(previousAyah)

    if (previousAlternate && alternate?.number === previousAlternate.number) {
      setAlternate(previousAlternate)
    }
  }

  return {
    page,
    shownPage,
    shownEdition,
    visibleWords,
    activeWord,
    highlightedAyah: alternate ? alternateAyah : selectedAyah,
    alternate,
    selected,
    selectedAyah,
    originStatus,
    cancelPageRequest,
    cancelQuestionPage,
    changePage,
    openRecordedWord,
    openOriginalPage,
    openPassage,
    focusOriginalWord,
    highlightAayah,
    highlightWord,
    highlightQuestion,
    restoreSelection,
    onPageReady: setVisiblePage,
    pageHeading,
    returnToOriginal,
  }
}
