import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { openExplorer } from './explorer.test-data'
import { renderAtPath } from '../src/app/test-utils/render-at-path'
import {
  buildFontResponse,
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'

it('shows the selected word reference and returns focus on closing details', async () => {
  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })

  await user.click(word)

  expect(screen.getByText('1:1:1')).toBeVisible()
  expect(word).toHaveAttribute('aria-pressed', 'true')

  await user.click(screen.getByRole('button', { name: 'Close details' }))

  expect(word).toHaveFocus()
  expect(screen.queryByText('1:1:1')).not.toBeInTheDocument()
})

async function serveLaterPages() {
  const sample = await buildQulPageResponse().json()

  server.use(
    ...[19, 20].flatMap((page) => [
      http.get(getQulAssetUrl(`p${page}.json`), () =>
        HttpResponse.json({ ...sample, page }),
      ),
      http.get(getQulAssetUrl(`p${page}.woff2`), buildFontResponse),
    ]),
  )
}

it('opens page 19 from a direct link and clears the selection on the next page', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  await serveLaterPages()
  renderAtPath(`${import.meta.env.BASE_URL}quran-com-content-explorer/?page=19`)
  await screen.findByRole('region', { name: 'Page 19' })
  await user.click(screen.getByRole('button', { name: 'بِسۡمِ' }))

  expect(screen.getByText('1:1:1')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Next page' }))

  expect(await screen.findByRole('region', { name: 'Page 20' })).toBeVisible()
  expect(location.search).toBe('?page=20')
  expect(screen.queryByText('1:1:1')).not.toBeInTheDocument()
})

it('jumps to a typed page, goes back one page and follows browser history', async () => {
  await serveLaterPages()
  const user = openExplorer()
  const input = await screen.findByRole('spinbutton', { name: 'Page number' })

  await user.clear(input)
  await user.type(input, '20{Enter}')

  expect(location.search).toBe('?page=20')

  await user.click(screen.getByRole('button', { name: 'Previous page' }))

  expect(location.search).toBe('?page=19')

  history.back()

  expect(await screen.findByDisplayValue('20')).toBeVisible()
})

it('browses all 262 operations and identifies a comment deletion as reference only', async () => {
  const user = openExplorer()

  await user.click(
    await screen.findByRole('button', { name: 'Browse all APIs' }),
  )

  expect(screen.getByText('262 operations')).toBeVisible()

  await user.click(screen.getByText('Comments'))
  await user.click(screen.getByText('/v1/comments/{id}/delete'))

  const operation = within(
    screen.getByRole('group', { name: 'GET /v1/comments/{id}/delete' }),
  )

  expect(operation.getByText('Reference only · Changes data')).toBeVisible()
  expect(operation.getByText('CommentsController_deleteComment')).toBeVisible()
})

it('filters by operation, family and access and resets an empty result to the full index', async () => {
  const user = openExplorer()
  await user.click(
    await screen.findByRole('button', { name: 'Browse all APIs' }),
  )
  const search = screen.getByRole('searchbox', { name: 'Search APIs' })

  await user.type(search, 'qiraat')
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Access' }),
    'Access required',
  )

  expect(screen.getByText('11 operations')).toBeVisible()
  expect(screen.getByText('/qiraat/readers')).toBeVisible()

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'API family' }),
    'User-related APIs',
  )

  expect(screen.getByText('No matching operations')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Reset' }))

  expect(search).toHaveFocus()
  expect(screen.getByText('262 operations')).toBeVisible()
})

it('shows production sources by language and keeps the word selected across tabs', async () => {
  server.use(
    http.get(
      '*/functions/v1/quran-reader/v3/quran-com-content-explorer/sources',
      () =>
        HttpResponse.json([
          {
            group: 'Tafsir',
            language: 'Arabic',
            id: 926,
            name: 'تفسير الجلالين',
          },
          {
            group: 'Translations',
            language: 'English',
            id: 20,
            name: 'Saheeh International',
          },
        ]),
    ),
  )

  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

  await user.click(screen.getByRole('tab', { name: 'Sources' }))
  await user.selectOptions(
    await screen.findByRole('combobox', { name: 'Language' }),
    'Arabic',
  )

  expect(screen.getByText('تفسير الجلالين')).toBeVisible()
  expect(screen.queryByText('Saheeh International')).not.toBeInTheDocument()

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Language' }),
    'English',
  )

  expect(screen.getByText('Saheeh International')).toBeVisible()
  expect(screen.queryByText('تفسير الجلالين')).not.toBeInTheDocument()

  await user.click(screen.getByRole('tab', { name: 'Explore' }))

  expect(screen.getByText('1:1:1')).toBeVisible()
})

it('opens the translation operation for the selected aayah and restores the word on Escape', async () => {
  const user = openExplorer()
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })

  word.focus()
  await user.keyboard('{Enter}')

  expect(screen.getByRole('button', { name: 'Close details' })).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Translation' }))

  expect(screen.getByRole('tab', { name: 'API' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  expect(
    screen.getByText('/translations/{resource_id}/by_ayah/1:1'),
  ).toBeVisible()
  expect(screen.getByText('list-ayah-translations')).toBeVisible()

  await user.keyboard('{Escape}')

  expect(word).toHaveFocus()
  expect(screen.queryByText('1:1:1')).not.toBeInTheDocument()
})

const translationEndpoint =
  '*/functions/v1/quran-reader/v3/quran-com-content-explorer/translation'

function buildTranslation(key = '1:1', text = 'Opening passage') {
  return HttpResponse.json({
    environment: 'production',
    translations: [
      {
        id: 25,
        verse_key: key,
        resource_id: 20,
        resource_name: 'Saheeh International',
        text,
        private: 'secret',
      },
    ],
  })
}

it('shares one attributed translation and its safe JSON across Explore, Sources and API', async () => {
  const read = vi.fn(() => buildTranslation())
  server.use(
    http.get(translationEndpoint, ({ request }) => {
      expect(new URL(request.url).searchParams.get('ayah')).toBe('1:1')

      return read()
    }),
    http.get(
      '*/functions/v1/quran-reader/v3/quran-com-content-explorer/sources',
      () =>
        HttpResponse.json([
          {
            group: 'Translations',
            language: 'English',
            id: 20,
            name: 'Saheeh International',
          },
        ]),
    ),
  )

  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Read translation' }))

  expect(await screen.findByText('Opening passage')).toBeVisible()
  expect(screen.getByText(/Saheeh International · ID 20/)).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'Sources' }))

  expect(await screen.findByText('English · ID 20')).toBeVisible()
  expect(screen.getByText('Opening passage')).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'API' }))

  expect(screen.getByText(/GET .*translations\/20\/by_ayah\/1:1/)).toBeVisible()
  expect(screen.getByText(/200 OK/)).toBeVisible()
  expect(screen.getByText(/Quran Foundation · production/)).toBeVisible()

  const json = screen.getByLabelText('Translation response')
  expect(json).toHaveTextContent('"verse_key": "1:1"')
  expect(json).toHaveTextContent('"text": "Opening passage"')
  expect(json).not.toHaveTextContent('secret')
  expect(read).toHaveBeenCalledTimes(1)
})

it('withholds a mismatched translation and retries the selected aayah', async () => {
  server.use(
    http.get(
      translationEndpoint,
      () => buildTranslation('1:2', 'Wrong passage'),
      { once: true },
    ),
    http.get(translationEndpoint, () => buildTranslation()),
  )

  const user = openExplorer()
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Read translation' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Translation unavailable for 1:1',
  )
  expect(screen.queryByText('Wrong passage')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Retry translation' }))

  expect(await screen.findByText('Opening passage')).toBeVisible()
})

it('keeps keyboard focus on the response control and replaces the first passage when selecting the next aayah', async () => {
  const sample = await buildQulPageResponse().json()
  const user = openExplorer()
  server.use(
    http.get(getQulAssetUrl('p1.json'), () =>
      HttpResponse.json({
        ...sample,
        lines: [
          ...sample.lines,
          {
            type: 'ayah',
            centered: true,
            tokens: [
              { glyph: '', ref: '1:2:1', text: 'الحمد' },
              { glyph: '', ref: null, text: '٢' },
            ],
          },
        ],
      }),
    ),
    http.get(translationEndpoint, ({ request }) =>
      new URL(request.url).searchParams.get('ayah') === '1:2'
        ? buildTranslation('1:2', 'Second passage')
        : buildTranslation(),
    ),
  )

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  screen.getByRole('button', { name: 'Read translation' }).focus()
  await user.keyboard('{Enter}')

  expect(await screen.findByText('Opening passage')).toBeVisible()
  expect(screen.getByText(/API response · 200 OK/)).toHaveFocus()

  await user.click(screen.getByRole('button', { name: 'الحمد' }))

  expect(await screen.findByText('Second passage')).toBeVisible()
  expect(screen.queryByText('Opening passage')).not.toBeInTheDocument()
})

it('ends the live translation when the selected word is tapped again', async () => {
  const read = vi.fn(() => buildTranslation())
  server.use(http.get(translationEndpoint, read))

  const user = openExplorer()
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
  await user.click(word)
  await user.click(screen.getByRole('button', { name: 'Read translation' }))
  await screen.findByText('Opening passage')

  await user.click(word)
  await user.click(word)

  expect(screen.getByRole('button', { name: 'Read translation' })).toBeVisible()
  expect(read).toHaveBeenCalledTimes(1)
})

it('selects the whole aayah from its marker and returns keyboard focus to it', async () => {
  server.use(
    http.get(
      '*/functions/v1/quran-reader/v3/quran-com-content-explorer/details',
      () => new HttpResponse(null, { status: 503 }),
    ),
  )

  const user = openExplorer()
  const marker = await screen.findByRole('button', { name: 'Aayah 1:1' })

  marker.focus()
  await user.keyboard('{Enter}')

  expect(marker).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText('Aayah 1:1')).toBeVisible()
  expect(screen.queryByText('1:1:1')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Close details' })).toHaveFocus()

  await user.keyboard('{Escape}')

  expect(marker).toHaveFocus()
  expect(marker).toHaveAttribute('aria-pressed', 'false')
})

it('explains why an invalid page link opens the first page', async () => {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

  renderAtPath(
    `${import.meta.env.BASE_URL}quran-com-content-explorer/?page=605`,
  )

  expect(
    await screen.findByText('Invalid page. Showing page 1 of 604.'),
  ).toBeVisible()
  expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
})

it('distinguishes the verified Search grant from running a search request', async () => {
  const user = openExplorer()
  await user.click(
    await screen.findByRole('button', { name: 'Browse all APIs' }),
  )

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'API family' }),
    'Quran.Foundation Search API',
  )

  expect(screen.getByText('Search · Grant verified 27 Dec 2026')).toBeVisible()
  expect(
    screen.getByText('Reference only. No requests are sent.'),
  ).toBeVisible()
})

it('finds a production reciter by Arabic name and resets an empty source search', async () => {
  server.use(
    http.get(
      '*/functions/v1/quran-reader/v3/quran-com-content-explorer/sources',
      () =>
        HttpResponse.json([
          {
            group: 'Qaris',
            id: 7,
            language: 'Arabic',
            name: 'Mishari',
            detail: 'مشاري',
          },
          {
            group: 'Tafsir',
            id: 14,
            language: 'Arabic',
            name: 'تفسير ابن كثير',
          },
        ]),
    ),
  )

  const user = openExplorer()
  await user.click(await screen.findByRole('tab', { name: 'Sources' }))
  const search = await screen.findByRole('searchbox', {
    name: 'Search sources',
  })

  await user.type(search, 'مشاري')

  expect(screen.getByText('Mishari')).toBeVisible()
  expect(screen.getByText(/^1 production listing\./)).toBeVisible()
  expect(screen.queryByText('تفسير ابن كثير')).not.toBeInTheDocument()

  await user.type(search, 'x')

  expect(screen.getByText('No matching sources')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Reset' }))

  expect(search).toHaveFocus()
  expect(screen.getByText('تفسير ابن كثير')).toBeVisible()
})

it('keeps the printed page visible and retries a failed source list', async () => {
  const endpoint =
    '*/functions/v1/quran-reader/v3/quran-com-content-explorer/sources'
  server.use(
    http.get(endpoint, () => new HttpResponse(null, { status: 503 }), {
      once: true,
    }),
    http.get(endpoint, () =>
      HttpResponse.json([
        { group: 'Tafsir', language: 'Arabic', id: 14, name: 'تفسير ابن كثير' },
      ]),
    ),
  )

  const user = openExplorer()
  await user.click(await screen.findByRole('tab', { name: 'Sources' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load sources',
  )
  expect(screen.getByRole('region', { name: 'Page 1' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry sources' }))

  expect(await screen.findByText('تفسير ابن كثير')).toHaveAttribute(
    'lang',
    'ar',
  )
})
