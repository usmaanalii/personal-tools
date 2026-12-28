import type { Tilawa } from '@tilawa/core'
import { useEffect, useState } from 'react'
import { prepareEngine, restoreEngine } from './recognition'

export function useEngine() {
  const [engine, setEngine] = useState<Tilawa>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  useEffect(
    () => () => {
      void engine?.dispose()
    },
    [engine],
  )

  useEffect(() => {
    let closed = false
    void restoreEngine(setBusy)
      .then((loaded) => {
        if (closed) {
          void loaded?.dispose()
          return
        }
        setEngine(loaded)
      })
      .catch(() =>
        setError('Could not restore Tilawa. Reconnect and prepare again.'),
      )
      .finally(() => setBusy(''))

    return () => {
      closed = true
    }
  }, [])

  async function prepare() {
    setBusy('Preparing…')
    setError('')
    try {
      setEngine(await prepareEngine(setBusy))
    } catch (reason) {
      setError(
        `Could not prepare Tilawa. Check your connection and retry. ${String(reason)}`,
      )
    } finally {
      setBusy('')
    }
  }

  return { engine, busy, setBusy, error, setError, prepare }
}
