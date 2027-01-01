import { useMemo, useState } from 'react'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'

export function flagKey(accountId: string, id: StudyQuestion['id']) {
  return `study-flag:${accountId}:${id}`
}

export function useSavedFlags(
  accountId: string,
  questions: readonly StudyQuestion[] | undefined,
) {
  const stored = useMemo(() => {
    try {
      return new Set(
        questions?.filter(
          ({ id }) => localStorage.getItem(flagKey(accountId, id)) === '1',
        ),
      )
    } catch {
      return undefined
    }
  }, [accountId, questions])
  const [changes, setChanges] = useState<ReadonlyMap<string, boolean>>(
    new Map(),
  )
  const [failed, setFailed] = useState(false)
  const flags =
    questions?.filter(
      (question) => changes.get(question.id) ?? stored?.has(question),
    ) ?? []

  function setFlag(id: StudyQuestion['id'], flagged: boolean) {
    setChanges((previous) => new Map(previous).set(id, flagged))

    try {
      const key = flagKey(accountId, id)

      if (flagged) localStorage.setItem(key, '1')
      else localStorage.removeItem(key)
    } catch {
      setFailed(true)
    }
  }

  return { flags, setFlag, unavailable: failed || !stored }
}
