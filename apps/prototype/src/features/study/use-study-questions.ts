import { useEffect, useMemo, useRef, useState } from 'react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import {
  createStudyQuestionClient,
  type StudyQuestion,
  type QuestionUpdate,
  StudyAnswerChangedError,
  StudySessionExpiredError,
} from './study-question-client'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'

export function useStudyQuestions(
  accountId: string,
  getAccessToken: (accountId: string) => Promise<string>,
  page: Parameters<
    ReturnType<typeof createStudyQuestionClient>['list']
  >[1] = 'full',
) {
  const client = useMemo(
    () => createStudyQuestionClient(accountId, () => getAccessToken(accountId)),
    [accountId, getAccessToken],
  )
  const lifetime = useRef<AbortController | null>(null)
  const queryClient = useAccountQueryClient()
  const questionList = queryOptions({
    queryKey: ['study-questions', accountId, page],
    queryFn: ({ signal }) => client.list(signal, page),
  })
  const {
    data: questions,
    error: listError,
    refetch,
  } = useQuery(questionList, queryClient)
  const loadFailed = !questions && !!listError
  const [sessionExpired, setSessionExpired] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller

    return () => controller.abort()
  }, [])

  async function reload() {
    return (await refetch({ throwOnError: true })).data
  }

  function removeFromCache(id: StudyQuestion['id']) {
    queryClient.setQueryData(questionList.queryKey, (rows) =>
      rows?.filter((row) => row.id !== id),
    )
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
        await reload()
      }

      if (error instanceof StudySessionExpiredError && !signal.aborted)
        setSessionExpired(true)

      throw error
    }
  }

  return {
    questions,
    loadFailed,
    retry: refetch,
    sessionExpired:
      sessionExpired || listError instanceof StudySessionExpiredError,
    updateQuestion,
    removeFromCache,
    reload,
    operations: { client, lifetime, onExpired: () => setSessionExpired(true) },
  }
}
