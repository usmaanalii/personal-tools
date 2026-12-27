import {
  useCallback,
  useRef,
  useLayoutEffect,
  useEffect,
  useState,
} from 'react'
import type { ReaderSearch } from './reader-search'
import type { Word } from './aayah-view'
import type { createEditionSource } from '../src/features/mushaf/edition-source'
import {
  type MushafWordActivation,
  type WordReference,
  validPage,
} from '../src/features/mushaf/mushaf-page'
import { acquirePage } from '../src/features/mushaf/mushaf-resources'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { getLibraryOrigin } from './library/library-origin'

export function useWordNavigation({
  navigate,
  search,
  source,
  pageAttempt,
  controlsOpen,
  findOpen,
  onActivate,
}: {
  readonly navigate: (options: {
    readonly search: Pick<ReaderSearch, 'page' | 'view' | 'word'> &
      Partial<Pick<ReaderSearch, 'ayah'>>
  }) => Promise<void>
  readonly search: ReaderSearch
  readonly source: ReturnType<typeof createEditionSource>
  readonly pageAttempt: number
  readonly controlsOpen: boolean
  readonly findOpen: boolean
  readonly onActivate: () => void
}) {
  const { page, word, view, layout, ayah } = search
  const [selected, setSelected] = useState<Pick<
    MushafWordActivation,
    'ref' | 'text'
  > | null>(null)
  const [returnToWordSearch, setReturnToWordSearch] = useState(false)
  const readingArea = useRef<HTMLElement>(null)
  const readingScroll = useRef<
    { readonly page: number; readonly top: number } | undefined
  >(undefined)
  const [missingOccurrence, setMissingOccurrence] = useState<WordReference>()
  const [navigationError, setNavigationError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement | null>(null)
  const wordElements = useRef(new Map<WordReference, HTMLButtonElement>())
  const selectedReference = useRef<WordReference | null>(null)
  const pendingFocus = useRef<WordReference | null>(null)
  const pendingLookupReveal = useRef<WordReference | undefined>(undefined)
  const pendingAyahReveal = useRef<WordReference | undefined>(undefined)
  const navigationSequence = useRef(0)
  const lookupReference = findOpen || controlsOpen ? undefined : selected?.ref

  // biome-ignore lint/correctness/useExhaustiveDependencies: A layout change mounts different word elements.
  useLayoutEffect(() => {
    pendingLookupReveal.current = undefined

    const element = lookupReference && wordElements.current.get(lookupReference)

    if (element) element.scrollIntoView?.({ block: 'nearest' })
    else pendingLookupReveal.current = lookupReference

    if (
      selected ||
      controlsOpen ||
      !readingScroll.current ||
      !readingArea.current
    )
      return

    if (readingScroll.current.page === page)
      readingArea.current.scrollTop = readingScroll.current.top

    readingScroll.current = undefined
  }, [controlsOpen, layout, lookupReference, page, selected])

  useLayoutEffect(() => {
    const area = readingArea.current

    if (!area || !lookupReference || typeof ResizeObserver === 'undefined')
      return

    const observer = new ResizeObserver(() => {
      wordElements.current
        .get(lookupReference)
        ?.scrollIntoView({ block: 'nearest' })
    })

    observer.observe(area)

    return () => observer.disconnect()
  }, [lookupReference])

  useLayoutEffect(() => {
    const reference = wordReferenceSchema.safeParse(`${ayah}:1`)
    pendingAyahReveal.current = undefined

    if (view === 'word' || !reference.success) return
    if (
      source.edition !== 'foundation-1441h' &&
      getLibraryOrigin(reference.data, source.edition).page !== page
    )
      return

    const element = wordElements.current.get(reference.data)
    if (element) element.scrollIntoView?.({ block: 'nearest' })
    else pendingAyahReveal.current = reference.data
  }, [ayah, page, view, source.edition])

  useEffect(
    () => () => {
      navigationSequence.current += 1
    },
    [],
  )

  const getPageWords = useCallback(
    async (number: number) => {
      if (layout === 'aayah')
        return source.loadWords(number, {
          signal: new AbortController().signal,
        })

      const pageResource = acquirePage(number, source, false)
      try {
        const loaded = await pageResource.ready

        return (
          loaded?.lines.flatMap((line) =>
            line.type === 'ayah'
              ? line.tokens.filter((token) => token.ref !== null)
              : [],
          ) ?? []
        )
      } finally {
        pageResource.release()
      }
    },
    [layout, source],
  )

  async function showWord(direction: -1 | 1) {
    if (!selected) return

    const sequence = ++navigationSequence.current
    setNavigationError(null)

    try {
      const words = await getPageWords(page)
      if (sequence !== navigationSequence.current) return
      const index = words.findIndex((word) => word.ref === selected.ref)
      if (index < 0) return

      const next = words[index + direction]

      if (next?.ref) {
        selectedReference.current = next.ref
        setSelected({ ...selected, ref: next.ref, text: next.text })
        await navigate({ search: { page, ayah, view: 'word', word: next.ref } })
        return
      }

      const destinationNumber = page + direction
      if (!validPage(destinationNumber)) return

      const destinationWords = await getPageWords(destinationNumber)
      if (sequence !== navigationSequence.current) return
      const word =
        direction === 1 ? destinationWords[0] : destinationWords.at(-1)

      if (!word?.ref) return

      await navigate({
        search: { page: destinationNumber, view: 'word', word: word.ref },
      })
      if (sequence !== navigationSequence.current) return
      selectedReference.current = word.ref
      setSelected({ ...selected, ref: word.ref, text: word.text })
    } catch {
      if (sequence !== navigationSequence.current) return

      setNavigationError(
        `Unable to load the ${direction === 1 ? 'next' : 'previous'} word`,
      )
    }
  }

  const selectLinkedWord = useCallback(
    (words: readonly Word[] | undefined) => {
      if (!word) return

      if (!words) {
        setSelected(null)
        return
      }

      const selectedWord = words.find((token) => token.ref === word)

      if (!selectedWord?.ref) {
        setMissingOccurrence(word)
        setSelected(null)
        return
      }

      setMissingOccurrence(undefined)
      const { ref, text } = selectedWord
      selectedReference.current = ref
      setSelected((previous) =>
        previous?.ref === ref && previous.text === text
          ? previous
          : { ref, text },
      )
    },
    [word],
  )

  useEffect(() => {
    navigationSequence.current += 1
    setNavigationError(null)

    if (view !== 'word' || !word) {
      setSelected(null)
      return
    }

    if (layout === 'aayah') return

    let current = true
    const pageResource = acquirePage(page, source, pageAttempt > 0)

    void pageResource.ready
      .then((loaded) => {
        if (!current || !loaded) return

        selectLinkedWord(
          loaded.lines.flatMap((line) =>
            line.type === 'ayah' ? line.tokens : [],
          ),
        )
      })
      .catch(() => {
        if (current) setSelected(null)
      })

    return () => {
      current = false
      pageResource.release()
    }
  }, [layout, page, pageAttempt, source, view, word, selectLinkedWord])

  function clearSelection() {
    navigationSequence.current += 1
    setSelected(null)
  }

  function rememberScroll() {
    if (!selected && readingArea.current)
      readingScroll.current = { page, top: readingArea.current.scrollTop }
  }

  function activateWord(word: MushafWordActivation) {
    if (!controlsOpen) rememberScroll()

    onActivate()
    setReturnToWordSearch(false)
    navigationSequence.current += 1
    setNavigationError(null)
    selectedReference.current = word.ref
    setSelected(word)
    void navigate({
      search: { page, ayah, view: 'word', word: word.ref },
    })
  }

  function registerWord(ref: WordReference, element: HTMLButtonElement | null) {
    if (!element) {
      wordElements.current.delete(ref)
      return
    }

    wordElements.current.set(ref, element)
    if (pendingLookupReveal.current === ref) {
      pendingLookupReveal.current = undefined
      element.scrollIntoView?.({ block: 'nearest' })
    }

    if (pendingAyahReveal.current === ref) {
      pendingAyahReveal.current = undefined
      element.scrollIntoView?.({ block: 'nearest' })
    }

    if (pendingFocus.current !== ref) return

    pendingFocus.current = null

    if (document.activeElement === heading.current) element.focus()
  }

  function dismissWord() {
    navigationSequence.current += 1
    const ref = view === 'word' && word ? word : selectedReference.current
    const element = ref ? wordElements.current.get(ref) : undefined

    if (element)
      element.focus({ preventScroll: readingScroll.current?.page === page })
    else if (ref) {
      pendingFocus.current = ref
      heading.current?.focus({ preventScroll: true })
    }

    setReturnToWordSearch(false)
    setSelected(null)
    void navigate({
      search: { page, ayah, view: 'read', word: undefined },
    })
  }

  return {
    heading,
    lookupReference,
    readingArea,
    rememberScroll,
    selected,
    clearSelection,
    returnToWordSearch,
    setReturnToWordSearch,
    missingOccurrence,
    navigationError,
    getPageWords,
    showWord,
    selectLinkedWord,
    activateWord,
    registerWord,
    dismissWord,
  }
}
