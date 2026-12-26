import { useCallback, useEffect, useState } from 'react'
import { validPage } from '../src/features/mushaf/mushaf-pages'
import type { ReaderSearch } from './reader-search'

const pageKey = 'quran-vocabulary-page'
const hintKey = 'quran-vocabulary-word-hint-dismissed'

export function getReadingPreferences() {
  try {
    return {
      page: Number(localStorage.getItem(pageKey)),
      hintDismissed: localStorage.getItem(hintKey) === 'true',
    }
  } catch {
    return undefined
  }
}

export function useReadingPreferences(
  { origin, word, ayah, start, page }: ReaderSearch,
  canReturnToResults: boolean,
) {
  const [preferences] = useState(getReadingPreferences)
  const [savedPlace, setSavedPlace] = useState(() => {
    const saved = preferences?.page

    return !origin &&
      (word || ayah || start) &&
      saved !== undefined &&
      validPage(saved) &&
      saved !== page
      ? saved
      : undefined
  })
  const [hintDismissed, setHintDismissed] = useState(
    preferences?.hintDismissed ?? false,
  )
  const [storageUnavailable, setStorageUnavailable] = useState(!preferences)
  const savePreference = useCallback(
    (key: string, value: string) => {
      if (storageUnavailable) return

      try {
        localStorage.setItem(key, value)
      } catch {
        setStorageUnavailable(true)
      }
    },
    [storageUnavailable],
  )

  useEffect(() => {
    if (origin || savedPlace || canReturnToResults) return

    savePreference(pageKey, String(page))
  }, [origin, page, savedPlace, canReturnToResults, savePreference])

  function dismissHint() {
    savePreference(hintKey, 'true')
    setHintDismissed(true)
  }

  return {
    savedPlace,
    clearSavedPlace: () => setSavedPlace(undefined),
    hintDismissed,
    storageUnavailable,
    dismissHint,
  }
}
