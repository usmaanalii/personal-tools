import { screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { HttpResponse } from 'msw'
import { fontIntegrity } from '../../src/features/mushaf/mushaf.test-data'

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

export async function openReadingSettings(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Page menu' }))
  await user.click(screen.getByRole('button', { name: /Reading settings/ }))
}

export function resetVocabularyReader() {
  localStorage.removeItem('quran-vocabulary-page')
  window.history.pushState({}, '', '/')
}
