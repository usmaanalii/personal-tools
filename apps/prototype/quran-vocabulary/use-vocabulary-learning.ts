import { getPageCoverage } from './coverage'
import { useEffect, useRef, useState } from 'react'
import type { WordReference } from '../src/features/mushaf/mushaf-page'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import type { LearningAction } from './learning-actions'
import {
  type createLearningClient,
  VocabularyRemovalChangedError,
  VocabularySessionExpiredError,
} from './learning-client'

type LearningClient = ReturnType<typeof createLearningClient>
type PageStatusResults = Awaited<ReturnType<LearningClient['getPageStatus']>>

function getLearningAction({
  status,
  hasTranslation,
  canUndo,
}: {
  readonly status: PageStatusResults[number]['status'] | undefined
  readonly hasTranslation: boolean
  readonly canUndo: boolean
}): LearningAction | undefined {
  if (status === 'known') return 'remove'
  if (status === 'unknown' && hasTranslation) return 'learn'
  if (canUndo) return 'undo'

  return undefined
}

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
    results: PageStatusResults
  }>()
  const [pageStatusRefreshVersion, setPageStatusRefreshVersion] = useState(0)
  const [failedLearningPage, setFailedLearningPage] = useState<number>()
  const [pendingLearning, setPendingLearning] = useState(false)
  const [learningActionFailure, setLearningActionFailure] = useState<{
    occurrence: WordReference
    outcome:
      | { readonly kind: 'save_failed'; readonly action: LearningAction }
      | { readonly kind: 'removal_changed' }
      | { readonly kind: 'session_expired'; readonly action: LearningAction }
  }>()
  const [removalReceipt, setRemovalReceipt] = useState<{
    ref: WordReference
    removalId: string
  }>()
  const learningInFlight = useRef(false)
  const currentPageRequest = useRef<AbortController | undefined>(undefined)
  // biome-ignore lint/correctness/useExhaustiveDependencies: the version refreshes confirmed page status on request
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
          setRemovalReceipt((receipt) =>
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
  }, [getPageWords, page, client, pageStatusRefreshVersion])

  useEffect(() => {
    if (!client) return

    const refresh = () => {
      if (!learningInFlight.current) {
        setPageStatusRefreshVersion((version) => version + 1)
      }
    }
    const refreshAfterNavigation = (event: PageTransitionEvent) => {
      if (event.persisted) refresh()
    }
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refreshAfterNavigation)

    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refreshAfterNavigation)
    }
  }, [client])

  const currentPageStatuses =
    pageStatuses?.page === page ? pageStatuses.results : []
  const selectedStatus = currentPageStatuses.find(
    (result) => result.occurrence === selectedRef,
  )?.status
  const knownWords = new Set(
    currentPageStatuses.flatMap(({ occurrence, status }) =>
      status === 'known' ? [wordReferenceSchema.parse(occurrence)] : [],
    ),
  )

  const undoReceipt =
    removalReceipt?.ref === selectedRef ? removalReceipt : undefined

  async function saveWordLearningAction(action: LearningAction) {
    if (!selectedRef || !client || learningInFlight.current) return

    learningInFlight.current = true
    currentPageRequest.current?.abort()
    setPendingLearning(true)
    setLearningActionFailure(undefined)

    try {
      const ref = selectedRef

      if (action === 'remove') {
        const { removalId } = await client.remove(ref)
        setRemovalReceipt(removalId ? { ref, removalId } : undefined)
      }

      if (action === 'learn') {
        await client.learn(ref)
        setRemovalReceipt(undefined)
      }

      if (action === 'undo' && undoReceipt) {
        await client.undo(ref, undoReceipt.removalId)
        setRemovalReceipt(undefined)
      }

      const status = action === 'remove' ? 'unknown' : 'known'
      setPageStatuses((confirmed) => {
        if (confirmed?.page !== page) return confirmed

        return {
          page,
          results: confirmed.results.map((result) =>
            result.occurrence === ref ? { ...result, status } : result,
          ),
        }
      })
      setPageStatusRefreshVersion((version) => version + 1)
    } catch (error) {
      if (error instanceof VocabularyRemovalChangedError) {
        setRemovalReceipt(undefined)
        setLearningActionFailure({
          occurrence: selectedRef,
          outcome: { kind: 'removal_changed' },
        })
        setPageStatusRefreshVersion((version) => version + 1)

        return
      }

      setLearningActionFailure({
        occurrence: selectedRef,
        outcome: {
          kind:
            error instanceof VocabularySessionExpiredError
              ? 'session_expired'
              : 'save_failed',
          action,
        },
      })
    } finally {
      learningInFlight.current = false
      setPendingLearning(false)
    }
  }

  const canUndo = Boolean(undoReceipt)
  const failure =
    learningActionFailure?.occurrence === selectedRef
      ? learningActionFailure?.outcome
      : undefined
  const lookupFailed = failedLearningPage === page
  const coverageStatuses = lookupFailed
    ? []
    : currentPageStatuses.map(({ status }) => status)

  return {
    coverage: getPageCoverage(coverageStatuses),
    unverified: coverageStatuses.filter((status) => status === 'unresolved')
      .length,
    selectedUnverified: !lookupFailed && selectedStatus === 'unresolved',
    action: getLearningAction({
      status: selectedStatus,
      hasTranslation,
      canUndo,
    }),
    canUndo,
    saveWordLearningAction,
    retryAction: failure?.kind === 'save_failed' ? failure.action : undefined,
    removalChanged: failure?.kind === 'removal_changed',
    expiredAction:
      failure?.kind === 'session_expired' ? failure.action : undefined,
    knownWords,
    lookupFailed,
    pending: pendingLearning,
    refresh: () => setPageStatusRefreshVersion((version) => version + 1),
  }
}
