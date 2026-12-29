import { getPageCoverage } from './coverage'
import { queryOptions, skipToken, useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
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
  accountId,
  layout,
  page,
  getPageWords,
  selectedRef,
  includePractice,
  hasTranslation,
}: {
  readonly client: LearningClient | undefined
  readonly accountId: string | undefined
  readonly layout: string | undefined
  readonly page: number
  readonly getPageWords: (
    page: number,
  ) => Promise<readonly { readonly ref: WordReference | null }[]>
  readonly selectedRef: WordReference | undefined
  readonly includePractice: boolean
  readonly hasTranslation: boolean
}) {
  const queryClient = useAccountQueryClient()
  const [pendingLearning, setPendingLearning] = useState<LearningAction>()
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
  const statusQuery = queryOptions({
    queryKey: ['vocabulary-status', accountId, page, layout, includePractice],
    queryFn: client
      ? async ({ signal }): Promise<PageStatusResults> => {
          const words = await getPageWords(page)
          signal.throwIfAborted()
          const refs = words.flatMap(({ ref }) => (ref ? [ref] : []))

          return client.getPageStatus(refs, signal, includePractice)
        }
      : skipToken,
  })
  const {
    data: currentPageStatuses = [],
    isPending,
    isError: lookupFailed,
    refetch,
  } = useQuery(statusQuery, queryClient)

  if (
    removalReceipt &&
    currentPageStatuses.some(
      ({ occurrence, status }) =>
        occurrence === removalReceipt.ref && status === 'known',
    )
  ) {
    setRemovalReceipt(undefined)
  }

  useEffect(() => {
    if (!client) return

    const refresh = () => {
      if (!learningInFlight.current) {
        void refetch()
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
  }, [client, refetch])

  const selected = currentPageStatuses.find(
    (result) => result.occurrence === selectedRef,
  )
  const selectedStatus = selected?.status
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
    setPendingLearning(action)
    setLearningActionFailure(undefined)

    try {
      await queryClient.cancelQueries({ queryKey: statusQuery.queryKey })
      const ref = selectedRef

      const removal = action === 'remove' ? await client.remove(ref) : undefined

      if (action === 'learn') {
        await client.learn(ref)
      }

      if (action === 'undo' && undoReceipt) {
        await client.undo(ref, undoReceipt.removalId)
      }

      setRemovalReceipt(
        removal?.removalId ? { ref, removalId: removal.removalId } : undefined,
      )

      const status = action === 'remove' ? 'unknown' : 'known'
      queryClient.setQueryData(statusQuery.queryKey, (confirmed) =>
        confirmed?.map((result) =>
          result.occurrence === ref ? { ...result, status } : result,
        ),
      )
      void queryClient.invalidateQueries({
        queryKey: ['vocabulary-status', accountId],
      })
    } catch (error) {
      if (error instanceof VocabularyRemovalChangedError) {
        setRemovalReceipt(undefined)
        setLearningActionFailure({
          occurrence: selectedRef,
          outcome: { kind: 'removal_changed' },
        })
        void queryClient.invalidateQueries({
          queryKey: ['vocabulary-status', accountId],
        })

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
      setPendingLearning(undefined)
    }
  }

  const canUndo = Boolean(undoReceipt)
  const failure =
    learningActionFailure?.occurrence === selectedRef
      ? learningActionFailure?.outcome
      : undefined
  const coverageStatuses = lookupFailed
    ? []
    : currentPageStatuses.map(({ status }) => status)

  return {
    practice: selected?.practice,
    practiceWords: new Set(
      currentPageStatuses.flatMap(({ occurrence, status, practice }) =>
        status !== 'unresolved' &&
        practice !== 'unavailable' &&
        practice?.word === occurrence
          ? [wordReferenceSchema.parse(occurrence)]
          : [],
      ),
    ),
    verifying: Boolean(client) && isPending,
    verifiedWords: client
      ? new Set(
          currentPageStatuses
            .filter(({ status }) => status !== 'unresolved')
            .map(({ occurrence }) => occurrence),
        )
      : undefined,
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
    refresh: () => void refetch(),
  }
}
