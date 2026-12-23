import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import {
  buildQulPageResponse,
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { buildGrammarFixture } from '../quran/test-utils/word-study-grammar'
import userEvent from '@testing-library/user-event'
import {
  renderAtPath,
  resetVocabularyReader,
} from './test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

describe('Vocabulary reader', () => {
  it('loads one translation file while moving between words', async () => {
    const user = userEvent.setup()
    const response = Promise.withResolvers<Response>()
    const request = vi.fn(() => response.promise)
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      response.resolve(HttpResponse.json({}))
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), () =>
        HttpResponse.json({
          page: 1,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [
                { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' },
                { glyph: '', ref: '1:1:2', text: 'ٱللَّهِ' },
              ],
            },
          ],
        }),
      ),
      http.get('*/qul/english-wbw-translation.json', request),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    await within(
      screen.getByRole('dialog', { name: 'Word meaning' }),
    ).findByText('ٱللَّهِ')

    expect(request).toHaveBeenCalledTimes(1)

    await act(async () =>
      response.resolve(HttpResponse.json({ '1:1:2': 'of Allah' })),
    )
    expect(await screen.findByText('of Allah')).toBeVisible()
  })

  it('announces while the selected word meaning loads', async () => {
    const user = userEvent.setup()
    const response = Promise.withResolvers<Response>()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      response.resolve(HttpResponse.json({}))
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () => response.promise),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(screen.getByRole('status')).toHaveTextContent('Loading meaning…')
  })

  it('reuses the loaded translation when reopening a word', async () => {
    const user = userEvent.setup()
    const requests = vi.fn(() => HttpResponse.json({ '1:1:1': 'In the name' }))
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', requests),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')
    const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
    await user.click(word)
    await screen.findByText('In the name')
    await user.click(screen.getByRole('button', { name: 'Close word details' }))

    await user.click(word)

    expect(await screen.findByText('In the name')).toBeVisible()
    expect(requests).toHaveBeenCalledTimes(1)
  })

  it('reports a translation request failure', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(
        '*/qul/english-wbw-translation.json',
        () => new HttpResponse(null, { status: 503 }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')

    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(await screen.findByText('Unable to load meaning')).toBeVisible()
  })

  it('retries loading a meaning after a request failure', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(
        '*/qul/english-wbw-translation.json',
        () => new HttpResponse(null, { status: 503 }),
        { once: true },
      ),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name' }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await screen.findByText('Unable to load meaning')

    await user.click(screen.getByRole('button', { name: 'Retry meaning' }))

    expect(await screen.findByText('In the name')).toBeVisible()
  })

  it('shows the contextual English meaning for the selected word', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name' }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')

    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(await screen.findByText('In the name')).toBeVisible()
  })

  it('shows the verified root when opening details for the selected word', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name' }),
      ),
      http.get('*/v3/chapters/1/verses/1/words/1', () =>
        HttpResponse.json({
          word: {
            chapter: 1,
            verse: 1,
            position: 1,
            arabic: 'بِسۡمِ',
            transliteration: null,
          },
          translation: {
            status: 'missing',
            source: 'Quran Foundation',
            language: 'en',
          },
          grammar: {
            source: 'Quranic Arabic Corpus 0.4',
            result: buildGrammarFixture(),
          },
        }),
      ),
    )
    renderAtPath('/personal-tools/quran-vocabulary/')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    await user.click(screen.getByText('Word details', { selector: 'summary' }))

    expect(await screen.findByText('سمو')).toBeVisible()
  })

  it('links to the source of the English word translation', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name' }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(
      screen.getByRole('link', {
        name: 'English Word by Word Translation, via QUL',
      }),
    ).toHaveAttribute(
      'href',
      'https://qul.tarteel.ai/resources/translation/english-word-by-word-translation?tab=licence',
    )
  })

  it('explains when a word meaning is unavailable', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')

    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(await screen.findByText('Meaning unavailable')).toBeVisible()
  })
})
