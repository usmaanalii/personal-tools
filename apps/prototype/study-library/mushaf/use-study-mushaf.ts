import { useCallback, useEffect, useRef, useState } from 'react'
import { validPage } from '../../src/features/mushaf/mushaf-page'
import { defaultQulEdition } from '../../src/features/mushaf/mushaf-source'
import type {
  MushafPageAssets,
  MushafSource,
} from '../../src/features/mushaf/mushaf-source'
import {
  choiceEditions,
  type MushafSourceChoice,
} from '../../src/features/mushaf/mushaf-source-select'
import { createEditionSource } from '../../src/features/mushaf/edition-source'
import { pageCount } from '../../src/features/mushaf/mushaf-pages'
import { getQulPassagePage } from '../../src/features/mushaf/qul-passage-page'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import type { StudyPassage } from '@prototype/src/features/study/study-passages'
import {
  getAayahReference,
  getEditionWord,
  getReferencedWords,
  getStudyPassageWord,
  getVisibleStudyLocation,
  locateStudyAayah,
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

function getChoice(edition: MushafSource['edition']): MushafSourceChoice {
  if (edition === 'foundation-1441h') return 'quran-com'

  return edition === 'qul-1421h' ? 'tarteel' : edition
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
  const [requestedChoice, setRequestedChoice] =
    useState<MushafSourceChoice>(defaultQulEdition)
  const [editionStatus, setEditionStatus] = useState<
    'idle' | 'loading' | 'failed'
  >('idle')
  const editionRequest = useRef<AbortController>(null)
  const originQuestion = useRef<StudyQuestion['id'] | undefined>(undefined)
  const sourceSelect = useRef<HTMLSelectElement>(null)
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
  const shownChoice = getChoice(shownEdition)
  const originalChoice = getChoice(
    originalSource?.source.edition ?? defaultQulEdition,
  )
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

  async function changeEdition(choice: MushafSourceChoice) {
    cancelPageRequest()

    if (choice === shownChoice && choice !== originalChoice) {
      setEditionStatus('idle')
      return
    }

    setRequestedChoice(choice)

    if (choice === originalChoice) {
      setVisiblePage(undefined)
      setAlternate(originalSource)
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
      const edition = choiceEditions[choice]
      const source = createEditionSource(edition)
      const verified = await locateStudyAayah(
        source,
        edition === 'foundation-1441h'
          ? shownPage
          : getQulPassagePage(activeWord ?? `${aayah}:1`, edition),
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

  async function openEditionPage(
    edition: MushafSource['edition'],
    originalPage: number,
    reference: string,
    word: StudyQuestion['word'],
  ) {
    const controller = new AbortController()
    editionRequest.current = controller
    originQuestion.current = questionId
    setOriginStatus('loading')

    try {
      const source = createEditionSource(edition)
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

  async function openOriginalPage(
    question: Pick<
      StudyQuestion,
      'page' | 'edition' | 'surah' | 'aayah' | 'word'
    >,
  ) {
    const { page: originalPage, edition, surah, aayah, word } = question
    if (originalPage === null || surah === null || aayah === null) return

    cancelPageRequest()
    setEditionStatus('idle')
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
    cancelPageRequest()
    setAlternate(undefined)
    setOriginalSource(undefined)
    setEditionStatus('idle')
    leaveLibrary()
  }

  function changeCapturePage(number: number) {
    if (
      !validPage(number) ||
      number > (alternate?.source.pageCount ?? pageCount) ||
      number === shownPage
    )
      return

    cancelPageRequest()
    setEditionStatus('idle')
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
    cancelQuestionPage,
    changeCapturePage,
    openOriginalPage,
    openPassage,
    focusOriginalWord,
    highlightAayah,
    highlightWord,
    highlightQuestion,
    restoreSelection,
    onPageReady: setVisiblePage,
    controls: {
      sourceSelect,
      changeEdition,
      editionStatus,
      alternate,
      shownChoice,
      originalChoice,
      requestedChoice,
    } as const,
  }
}
