import { render } from '@testing-library/react'
import App from '../../src/app/app'
import type { ReaderAuth } from '../../src/app/reader-account'
import { HttpResponse } from 'msw'
import { fontIntegrity } from '../../src/features/mushaf/mushaf.test-data'

export function renderAtPath(path: string, auth?: ReaderAuth) {
  window.history.pushState({}, '', path)

  return render(auth ? <App auth={auth} /> : <App />)
}

export function buildSecondPageResponse() {
  return HttpResponse.json({
    page: 2,
    fontIntegrity,
    lines: [
      {
        type: 'ayah',
        centered: true,
        tokens: [{ glyph: '', ref: '2:1:1', text: 'الم' }],
      },
    ],
  })
}

export function resetVocabularyReader() {
  localStorage.removeItem('quran-vocabulary-page')
  window.history.pushState({}, '', '/')
}
