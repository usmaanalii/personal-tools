import { useState } from 'react'

export type Attempt<Item> = {
  readonly item: Item
  readonly hinted: boolean
  readonly rating: 'remembered' | 'recognised' | 'missed' | 'skipped'
}

export function useReviewRound<Item>(selection: readonly Item[]) {
  const [retryItems, setRetryItems] = useState<readonly Item[]>()
  const items = retryItems ?? selection
  const [first, setFirst] = useState<readonly Attempt<Item>[]>()
  const [attempts, setAttempts] = useState<readonly Attempt<Item>[]>([])
  const current = items[attempts.length]
  const missed = attempts.filter((attempt) => attempt.rating === 'missed')

  function rate(rating: Attempt<Item>['rating'], hinted: boolean) {
    if (current === undefined) return

    setAttempts([...attempts, { item: current, rating, hinted }])
  }

  function retry() {
    setFirst(first ?? attempts)
    setRetryItems(missed.map((attempt) => attempt.item))
    setAttempts([])
  }

  return {
    current,
    attempts,
    rate,
    first,
    total: items.length,
    retry: missed.length ? retry : undefined,
  }
}
