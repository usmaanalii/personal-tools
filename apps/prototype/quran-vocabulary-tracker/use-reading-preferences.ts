import { useEffect, useState } from 'react'
import { validPage } from '../src/features/mushaf/mushaf-pages'
import type { ReaderSearch } from './reader-search'

const pageKey = 'quran-vocabulary-page'

export function getReadingPreferences() {
  try {
    return {
      page: Number(localStorage.getItem(pageKey)),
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
  const [storageUnavailable, setStorageUnavailable] = useState(!preferences)

  useEffect(() => {
    if (origin || savedPlace || canReturnToResults || storageUnavailable) return

    try {
      localStorage.setItem(pageKey, String(page))
    } catch {
      setStorageUnavailable(true)
    }
  }, [origin, page, savedPlace, canReturnToResults, storageUnavailable])

  return {
    savedPlace,
    clearSavedPlace: () => setSavedPlace(undefined),
    storageUnavailable,
  }
}
