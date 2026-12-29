import { useCallback, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import type { MushafWordActivation } from '../mushaf/mushaf-page'

export function useWordMeaning(
  selected: Pick<MushafWordActivation, 'ref'> | null,
) {
  const [meaning, setMeaning] = useState('Meaning unavailable')
  const [attempt, setAttempt] = useState(0)
  const translations = useRef<Record<string, string> | null>(null)
  const translationRequest = useRef<Promise<Record<string, string>> | null>(
    null,
  )

  const loadMeanings = useCallback(() => {
    if (translations.current) return Promise.resolve(translations.current)

    translationRequest.current ??= fetch(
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

    return translationRequest.current
  }, [])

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

    void loadMeanings()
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
  }, [selected, attempt, loadMeanings])

  const hasTranslation =
    meaning !== 'Meaning unavailable' &&
    meaning !== 'Loading meaning…' &&
    meaning !== 'Unable to load meaning'

  return {
    loadMeanings,
    meaning,
    hasTranslation,
    retryMeaning: () => setAttempt((value) => value + 1),
  }
}
