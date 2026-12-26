import { useCallback, useState } from 'react'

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

export function useReadingPreferences() {
  const [preferences] = useState(getReadingPreferences)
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

  const savePage = useCallback(
    (page: number) => savePreference(pageKey, String(page)),
    [savePreference],
  )

  function dismissHint() {
    savePreference(hintKey, 'true')
    setHintDismissed(true)
  }

  return {
    preferences,
    savePage,
    hintDismissed,
    storageUnavailable,
    dismissHint,
  }
}
