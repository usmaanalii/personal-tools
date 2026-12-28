import { useEffect, useState } from 'react'
import type { MushafSource } from '../src/features/mushaf/mushaf-source'
import type { Plan } from './recall'

async function prepareRange(
  source: MushafSource,
  start: number,
  end: number,
  signal: AbortSignal,
) {
  // Bound simultaneous font downloads for long selections on phones.
  for (let page = start; page <= end; page += 3) {
    signal.throwIfAborted()

    const batch = Array.from(
      { length: Math.min(3, end - page + 1) },
      (_, offset) => page + offset,
    )
    await Promise.all(batch.map((number) => source.load(number, signal, false)))
  }
}

export function usePreparedPages(source: MushafSource, plan: Plan | null) {
  const [ready, setReady] = useState<Plan>()
  const [failed, setFailed] = useState<Plan>()
  const first = plan?.words[0]
  const last = plan?.words.at(-1)
  const start = plan && first ? plan.pageOf(first) : 0
  const end = plan && last ? plan.pageOf(last) : 0
  const needed = plan && source.reuse === 'static' && end > start

  useEffect(() => {
    if (!plan || !needed) return

    const controller = new AbortController()
    const { signal } = controller
    setFailed(undefined)

    void prepareRange(source, start + 1, end, signal)
      .then(() => {
        if (!signal.aborted) setReady(plan)
      })
      .catch(() => {
        if (!signal.aborted) setFailed(plan)
      })

    return () => controller.abort()
  }, [source, plan, start, end, needed])

  if (!needed || ready === plan) return 'ready'
  if (failed === plan) return 'failed'

  return 'preparing'
}
