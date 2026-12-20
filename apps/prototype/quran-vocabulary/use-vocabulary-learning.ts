import { getPageCoverage } from './coverage'
import { useEffect, useRef, useState } from 'react'
import type { WordReference } from '../src/features/mushaf/mushaf-page'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import type { LearningAction } from './learning-actions'
import type { createLearningClient } from './learning-client'

type LearningClient = ReturnType<typeof createLearningClient>

export function useVocabularyLearning({
  client,
  page,
  getPageWords,
  selectedRef,
  hasTranslation,
}: {
  readonly client: LearningClient | undefined
  readonly page: number
  readonly getPageWords: (
    page: number,
  ) => Promise<readonly { readonly ref: WordReference | null }[]>
  readonly selectedRef: WordReference | undefined
  readonly hasTranslation: boolean
}) {
  const [pageStatuses, setPageStatuses] = useState<{
    page: number
    results: Awaited<
      ReturnType<ReturnType<typeof createLearningClient>['getPageStatus']>
    >
  }>()
  const [learningAttempt, refreshLearning] = useState(0)
  const [failedLearningPage, setFailedLearningPage] = useState<number>()
  const [pendingLearning, setPendingLearning] = useState(false)
  const [learningFailure, setLearningFailure] = useState<WordReference>()
  const [removedWord, setRemovedWord] = useState<{
    ref: WordReference
    removalId: string
  }>()
  const learningInFlight = useRef(false)
  const currentPageRequest = useRef<AbortController | undefined>(undefined)
  // biome-ignore lint/correctness/useExhaustiveDependencies: learningAttempt refreshes confirmed page status after a mutation
  useEffect(() => {
    if (!client) return

    const controller = new AbortController()
    currentPageRequest.current = controller

    void getPageWords(page)
      .then(async (words) => {
        const refs = words.flatMap(({ ref }) => (ref ? [ref] : []))

        if (!refs.length || controller.signal.aborted) return

        const results = await client.getPageStatus(refs, controller.signal)

        if (!controller.signal.aborted) {
          setPageStatuses({
            page,
            results: refs.map((occurrence) => ({
              occurrence,
              status:
                results.find((result) => result.occurrence === occurrence)
                  ?.status ?? 'unresolved',
            })),
          })
          setFailedLearningPage(undefined)
          setRemovedWord((receipt) =>
            receipt &&
            results.some(
              ({ occurrence, status }) =>
                occurrence === receipt.ref && status === 'known',
            )
              ? undefined
              : receipt,
          )
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailedLearningPage(page)
      })

    return () => controller.abort()
  }, [getPageWords, page, client, learningAttempt])

  useEffect(() => {
    if (!client) return

    const refresh = () => {
      if (!learningInFlight.current) refreshLearning((attempt) => attempt + 1)
    }
    window.addEventListener('focus', refresh)

    return () => window.removeEventListener('focus', refresh)
  }, [client])

  const selectedStatus =
    pageStatuses?.page === page
      ? pageStatuses.results.find((result) => result.occurrence === selectedRef)
          ?.status
      : undefined
  const knownWords = new Set(
    pageStatuses?.page === page
      ? pageStatuses.results.flatMap(({ occurrence, status }) =>
          status === 'known' ? [wordReferenceSchema.parse(occurrence)] : [],
        )
      : [],
  )

  const undoReceipt = removedWord?.ref === selectedRef ? removedWord : undefined

  async function changeLearning(action: LearningAction) {
    if (!selectedRef || !client || learningInFlight.current) return

    learningInFlight.current = true
    currentPageRequest.current?.abort()
    setPendingLearning(true)
    setLearningFailure(undefined)

    try {
      const ref = selectedRef

      if (action === 'remove') {
        const { removalId } = await client.remove(ref)
        setRemovedWord(removalId ? { ref, removalId } : undefined)
      }

      if (action === 'learn') {
        await client.learn(ref)
        setRemovedWord(undefined)
      }

      if (action === 'undo' && undoReceipt) {
        await client.undo(ref, undoReceipt.removalId)
        setRemovedWord(undefined)
      }

      setPageStatuses((confirmed) =>
        confirmed?.page === page
          ? {
              page,
              results: confirmed.results.map((result) =>
                result.occurrence === ref
                  ? {
                      ...result,
                      status: action === 'remove' ? 'unknown' : 'known',
                    }
                  : result,
              ),
            }
          : confirmed,
      )
      refreshLearning((attempt) => attempt + 1)
    } catch {
      setLearningFailure(selectedRef)
    } finally {
      learningInFlight.current = false
      setPendingLearning(false)
    }
  }

  const learningAction: LearningAction | undefined =
    selectedStatus === 'known'
      ? 'remove'
      : selectedStatus === 'unknown' && hasTranslation
        ? 'learn'
        : undoReceipt
          ? 'undo'
          : undefined

  return {
    coverage:
      pageStatuses?.page === page && failedLearningPage !== page
        ? getPageCoverage(pageStatuses.results.map(({ status }) => status))
        : undefined,
    unverified:
      pageStatuses?.page === page && failedLearningPage !== page
        ? pageStatuses.results.filter(({ status }) => status === 'unresolved')
            .length
        : 0,
    action: learningAction,
    canUndo: Boolean(undoReceipt),
    change: changeLearning,
    failed: learningFailure !== undefined && learningFailure === selectedRef,
    knownWords,
    lookupFailed: failedLearningPage === page,
    pending: pendingLearning,
    refresh: () => refreshLearning((attempt) => attempt + 1),
  }
}
