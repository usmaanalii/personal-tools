import { act, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { server } from '../src/test-server'
import { openExplorer } from './explorer.test-data'

const endpoint =
  '*/functions/v1/quran-reader/v3/quran-com-content-explorer/details'

function buildWord(position = 1, text = 'بِسۡمِ') {
  return {
    position,
    text_uthmani: text,
    text_qpc_hafs: text,
    char_type_name: 'word',
    page_number: 2,
    line_number: 1,
    translation: { language_name: 'english', text: 'In the name' },
    transliteration: { language_name: 'english', text: 'bis’mi' },
  }
}

function buildVerse(words = [buildWord()]) {
  return HttpResponse.json({
    ayah: '1:1',
    environment: 'production',
    path: 'verses/by_key/1:1?language=en',
    data: {
      verse: {
        verse_key: '1:1',
        text_uthmani: 'بِسْمِ',
        text_imlaei: 'بِسْمِ',
        text_indopak: 'بِسْمِ',
        text_uthmani_simple: 'بسم',
        text_imlaei_simple: 'بسم',
        page_number: 2,
        juz_number: 1,
        hizb_number: 1,
        rub_el_hizb_number: 1,
        ruku_number: 1,
        manzil_number: 1,
        sajdah_number: null,
        words,
      },
    },
  })
}

it('withholds a chapter introduction for another chapter and keeps the selected aayah available', async () => {
  server.use(
    http.get(endpoint, () =>
      HttpResponse.json({
        environment: 'production',
        ayah: '1:1',
        path: 'chapters/1/info?language=en',
        data: {
          chapter_info: {
            chapter_id: 2,
            resource_id: 1030,
            source: 'Ibn Ashur',
            text: 'Unexpected introduction',
          },
        },
      }),
    ),
  )

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Introduction' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Details unavailable for 1:1',
  )
  expect(screen.queryByText('Unexpected introduction')).not.toBeInTheDocument()
  expect(screen.getByText('1:1:1')).toBeVisible()
})

it('compares scripts for a marker and shows both page numbers and the same response in API', async () => {
  const read = vi.fn(() => buildVerse())
  server.use(
    http.get(endpoint, ({ request }) => {
      const params = new URL(request.url).searchParams
      expect(params.get('ayah')).toBe('1:1')
      expect(params.get('view')).toBe('verse')

      return read()
    }),
  )

  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'Aayah 1:1' }))
  await user.click(screen.getByRole('button', { name: 'Quran text' }))

  expect(await screen.findByText('بِسْمِ')).toHaveAttribute('dir', 'rtl')
  expect(screen.getByText(/QUL 1405H · page 1/)).toBeVisible()
  expect(screen.getByText(/Foundation · page 2/)).toBeVisible()
  expect(screen.getByText(/Juz 1 · Hizb 1/)).toBeVisible()

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Arabic script' }),
    'Imla’i simple',
  )

  expect(screen.getByText('بسم')).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'API' }))

  expect(screen.getByText(/GET .*verses\/by_key\/1:1/)).toBeVisible()
  expect(
    screen.queryByRole('combobox', { name: 'Arabic script' }),
  ).not.toBeInTheDocument()
  expect(screen.getByLabelText('Details response')).toHaveTextContent(
    '"text_uthmani": "بِسْمِ"',
  )
  expect(read).toHaveBeenCalledTimes(1)
})

it('opens aayah text directly from a marker and switches between translation and words without closing the page', async () => {
  server.use(
    http.get(endpoint, () => buildVerse()),
    http.get(
      '*/functions/v1/quran-reader/v3/quran-com-content-explorer/translation',
      () =>
        HttpResponse.json({
          environment: 'production',
          translations: [
            {
              id: 12,
              verse_key: '1:1',
              resource_id: 20,
              resource_name: 'Saheeh International',
              text: 'Translated passage',
            },
          ],
        }),
    ),
  )

  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'Aayah 1:1' }))

  expect(await screen.findByText('بِسْمِ')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Read translation' }))

  expect(await screen.findByText('Translated passage')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Word by word' }))

  expect(await screen.findByText('In the name')).toBeVisible()
  expect(screen.queryByText('Translated passage')).not.toBeInTheDocument()
})

it('switches from English to Arabic chapter information and inspects the Arabic response', async () => {
  server.use(
    http.get(endpoint, ({ request }) => {
      if (new URL(request.url).searchParams.get('view') === 'verse')
        return buildVerse()

      const arabic =
        new URL(request.url).searchParams.get('view') === 'intro-ar'

      return HttpResponse.json({
        environment: 'production',
        ayah: '1:1',
        path: 'chapters/1/info?language=' + (arabic ? 'ar' : 'en'),
        data: {
          chapter_info: {
            chapter_id: 1,
            resource_id: arabic ? 1028 : 1030,
            source: 'Ibn Ashur',
            text: arabic ? 'مقدمة' : 'Introduction text',
          },
        },
      })
    }),
  )

  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'Aayah 1:1' }))
  await user.click(screen.getByRole('button', { name: 'Introduction' }))

  expect(await screen.findByText('Introduction text')).toHaveAttribute(
    'lang',
    'en',
  )

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Introduction language' }),
    'Arabic',
  )

  expect(await screen.findByText('مقدمة')).toHaveAttribute('dir', 'rtl')
  expect(screen.queryByText('Introduction text')).not.toBeInTheDocument()
  expect(screen.getByText(/Ibn Ashur · ID 1028/)).toBeVisible()
  expect(screen.getByLabelText('Details response')).toHaveTextContent(
    '"resource_id": 1028',
  )
})

it('inspects layout geometry and the Mushafs response while keeping the saved page', async () => {
  server.use(
    http.get(endpoint, ({ request }) => {
      if (new URL(request.url).searchParams.get('view') === 'verse')
        return buildVerse()

      expect(new URL(request.url).searchParams.get('view')).toBe('layouts')

      return HttpResponse.json({
        environment: 'production',
        ayah: '1:1',
        path: 'mushafs',
        data: {
          mushafs: [
            {
              id: 7,
              name: 'Indopak',
              mushaf_type: 'indopak',
              pages_count: 548,
              lines_per_page: 16,
              font: 'indopak-nastaleeq',
              qirat: { id: 1, name: 'Hafs' },
            },
          ],
        },
      })
    }),
  )

  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'Aayah 1:1' }))
  await user.click(screen.getByRole('button', { name: 'Mushaf layouts' }))

  expect(await screen.findByText('Indopak')).toBeVisible()
  expect(screen.getByText(/548 pages · 16 lines/)).toBeVisible()
  expect(screen.getByText(/QUL 1405H · page 1/)).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'API' }))

  expect(screen.getByText('GET /content/api/v4/mushafs')).toBeVisible()
  expect(screen.getByLabelText('Details response')).toHaveTextContent(
    '"lines_per_page": 16',
  )
})

it.each([
  [buildWord(1, 'اللَّهِ')],
  [buildWord(), buildWord()],
  [buildWord(1, 'بِسۡمِ اللَّهِ')],
  [],
])(
  'keeps the page and withholds an ambiguous or missing word match %#',
  async (...words) => {
    server.use(http.get(endpoint, () => buildVerse(words)))

    const user = openExplorer()
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await user.click(screen.getByRole('button', { name: 'Word by word' }))

    expect(
      await screen.findByText('No verified match for 1:1:1.'),
    ).toBeVisible()
    expect(screen.queryByText('Selected word · 1:1:1')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Page 1' })).toBeVisible()
  },
)

it('shows the selected word meaning, transliteration and position with all words from the same response', async () => {
  const second = {
    ...buildWord(2, 'اللَّهِ'),
    translation: { language_name: 'english', text: 'of Allah' },
  }
  const request = vi.fn(() => buildVerse([buildWord(), second]))
  server.use(http.get(endpoint, request))

  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Quran text' }))
  await screen.findByText('بِسْمِ')
  await user.click(screen.getByRole('button', { name: 'Word by word' }))

  expect(
    screen.getByRole('region', { name: 'Selected word' }),
  ).toHaveTextContent('In the name · bis’mi')
  expect(screen.getByText('In the name')).toBeVisible()
  expect(screen.getByText('of Allah')).toBeVisible()
  expect(screen.getByText('Selected word · 1:1:1')).toBeVisible()
  expect(screen.getAllByText('bis’mi')[0]).toBeVisible()
  expect(screen.getByLabelText('Details response')).toHaveTextContent(
    '"position": 2',
  )
  expect(request).toHaveBeenCalledTimes(1)
})
