import { HttpResponse } from 'msw'
import { onTestFinished } from 'vitest'
import { fontIntegrity } from '../../src/features/mushaf/mushaf.test-data'

export function mockNativeDialog() {
  const dialogPrototype = HTMLDialogElement.prototype
  Object.defineProperties(dialogPrototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false
      },
    },
  })
  onTestFinished(() => {
    Reflect.deleteProperty(dialogPrototype, 'showModal')
    Reflect.deleteProperty(dialogPrototype, 'close')
  })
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
