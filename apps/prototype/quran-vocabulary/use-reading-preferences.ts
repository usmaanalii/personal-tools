import { useCallback, useEffect, useState } from 'react'
import { validPage } from '../src/features/mushaf/mushaf-pages'
import type { ReaderSearch } from './reader-search'
import {
  defaultQulEdition,
  qulEditionSchema,
  type QulEdition,
} from '../src/features/mushaf/mushaf-source'

const pageKey = 'quran-vocabulary-page'
const editionKey = 'quran-vocabulary-edition'
const hintKey = 'quran-vocabulary-word-hint-dismissed'

export function getReadingPreferences() {
  try {
    return {
      edition:
        qulEditionSchema.safeParse(localStorage.getItem(editionKey)).data ??
        defaultQulEdition,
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
  const [edition, setEdition] = useState<QulEdition>(
    preferences?.edition ?? defaultQulEdition,
  )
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
    edition,
    changeEdition(next: QulEdition) {
      setEdition(next)
      savePreference(editionKey, next)
    },
    savedPlace,
    clearSavedPlace: () => setSavedPlace(undefined),
    hintDismissed,
    storageUnavailable,
    dismissHint,
  }
}
