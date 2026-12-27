import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'

export function useWordMeaning(
  selected: Pick<MushafWordActivation, 'ref'> | null,
) {
  const [meaning, setMeaning] = useState('Meaning unavailable')
  const [attempt, setAttempt] = useState(0)
  const translations = useRef<Record<string, string> | null>(null)
  const translationRequest = useRef<Promise<Record<string, string>> | null>(
    null,
  )

  // A retry must repeat the request even when the selected word is unchanged.
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt triggers retry
  useEffect(() => {
    if (!selected) return

    if (translations.current) {
      setMeaning(
        translations.current[selected.ref]?.trim() || 'Meaning unavailable',
      )

      return
    }

    let current = true

    setMeaning('Loading meaning…')

    if (!translationRequest.current) {
      translationRequest.current = fetch(
        `${import.meta.env.BASE_URL}qul/english-wbw-translation.json`,
      )
        .then((response) => {
          if (!response.ok) throw new Error('Translation unavailable')

          return response.json()
        })
        .then((data: unknown) => {
          const parsed = z.record(z.string(), z.string()).parse(data)

          translations.current = parsed
          return parsed
        })
        .finally(() => {
          translationRequest.current = null
        })
    }

    void translationRequest.current
      .then((parsed) => {
        if (current)
          setMeaning(parsed[selected.ref]?.trim() || 'Meaning unavailable')
      })
      .catch(() => {
        if (current) setMeaning('Unable to load meaning')
      })

    return () => {
      current = false
    }
  }, [selected, attempt])

  const hasTranslation =
    meaning !== 'Meaning unavailable' &&
    meaning !== 'Loading meaning…' &&
    meaning !== 'Unable to load meaning'

  return {
    meaning,
    hasTranslation,
    retryMeaning: () => setAttempt((value) => value + 1),
  }
}
