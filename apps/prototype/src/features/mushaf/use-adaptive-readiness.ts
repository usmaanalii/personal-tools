import { useCallback, useState } from 'react'

export function useAdaptiveReadiness() {
  const [adaptiveReady, setAdaptiveReady] = useState(false)
  const onAdaptiveReady = useCallback(() => setAdaptiveReady(true), [])

  return { adaptiveReady, onAdaptiveReady }
}
