import { Button } from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import { ReaderAlert } from './reader-alert'

export function MushafFallback({
  retry,
  onRestore,
}: {
  readonly retry: () => Promise<boolean>
  readonly onRestore: () => void
}) {
  const [status, setStatus] = useState<'idle' | 'pending' | 'failed'>('idle')
  const current = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => current.current?.abort(), [])

  async function retryPrint() {
    if (current.current) return

    const controller = new AbortController()
    current.current = controller
    setStatus('pending')

    try {
      const restored = await retry()
      if (controller.signal.aborted) return

      if (restored) onRestore()
      else setStatus('failed')
    } catch {
      if (!controller.signal.aborted) setStatus('failed')
    } finally {
      current.current = undefined
    }
  }

  return (
    <section
      aria-label="Printed page recovery"
      className="grid justify-items-start gap-2 px-3 py-2"
    >
      <ReaderAlert>
        <strong className="block">Printed page unavailable</strong>

        {status === 'failed'
          ? 'The printed page is still unavailable.'
          : 'You can keep reading in Aayah view.'}
      </ReaderAlert>

      <Button
        icon="retry"
        size="compact"
        variant="ghost"
        aria-disabled={status === 'pending'}
        onClick={() => void retryPrint()}
      >
        {status === 'pending' ? 'Retrying Mushaf…' : 'Retry Mushaf'}
      </Button>
    </section>
  )
}
