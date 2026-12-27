import { render } from '@testing-library/react'
import { afterEach } from 'vitest'
import App from '@prototype/src/app/app'
import type { ReaderAuth } from '@prototype/src/app/reader-account'
import { mockVocabularyPage } from '../../test-utils/vocabulary-learning'

export const libraryPath = `${import.meta.env.BASE_URL}quran-vocabulary-tracker/library/`

export function renderLibrary({
  auth,
  search = '',
}: {
  auth?: ReaderAuth
  search?: string
} = {}) {
  mockVocabularyPage({ meanings: {} })
  window.history.replaceState({}, '', libraryPath + search)

  return render(<App {...(auth && { auth })} />)
}

afterEach(() => window.history.replaceState({}, '', '/'))
