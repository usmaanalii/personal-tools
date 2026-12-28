import { act, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { server } from '../src/test-server'
import { openExplorer } from './explorer.test-data'

const endpoint =
  '*/functions/v1/quran-reader/v3/quran-com-content-explorer/study'

it('returns from long commentary to the aayah tools using the study picker', async () => {
  server.use(
    http.get(endpoint, () =>
      HttpResponse.json({
        ayah: '1:1',
        view: '14',
        environment: 'production',
        path: 'tafsirs/14/by_ayah/1:1',
        items: [{ id: '14', title: 'ابن كثير', lang: 'ar', text: 'تفسير' }],
      }),
    ),
  )

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  const picker = screen.getByRole('combobox', { name: 'Study source' })
  await user.selectOptions(picker, '14')
  await screen.findByText('تفسير')
  await user.selectOptions(picker, 'Back to aayah tools')

  expect(screen.queryByText('تفسير')).toBeNull()
  expect(screen.getByRole('button', { name: 'Word by word' })).toBeVisible()
  expect(screen.getByText('1:1:1')).toBeVisible()
})

it('identifies verse media as catalogue metadata without promising a video for the aayah', async () => {
  server.use(
    http.get(endpoint, () =>
      HttpResponse.json({
        ayah: '1:1',
        view: 'media',
        environment: 'production',
        path: 'resources/verse_media',
        items: [
          { id: '64', title: 'Video commentary', lang: 'en', text: 'Bayyinah' },
        ],
      }),
    ),
  )

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Study source' }),
    'media',
  )

  expect(await screen.findByText('Bayyinah')).toBeVisible()
  expect(
    screen.getByRole('heading', { level: 2, name: 'Video commentary' }),
  ).toBeVisible()
  expect(screen.getByText(/No video verified for 1:1/)).toBeVisible()
})

it('distinguishes a source failure, empty coverage and restricted reflections without losing the selected word', async () => {
  server.use(
    http.get(endpoint, () => new HttpResponse(null, { status: 502 }), {
      once: true,
    }),
    http.get(endpoint, () =>
      HttpResponse.json({
        ayah: '1:1',
        view: 'answers-ar',
        path: 'answers/by_ayah/1:1',
        environment: 'production',
        items: [],
      }),
    ),
  )

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  const picker = screen.getByRole('combobox', { name: 'Study source' })
  await user.selectOptions(picker, 'answers-ar')

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Study unavailable for 1:1',
  )

  await user.click(screen.getByRole('button', { name: 'Retry study' }))

  expect(await screen.findByText('No verified results for 1:1.')).toBeVisible()

  await user.selectOptions(picker, 'reflections')
  await user.click(screen.getByRole('tab', { name: 'API' }))

  expect(screen.getByText(/403 Forbidden/)).toBeVisible()
  expect(screen.getByText('1:1:1')).toBeVisible()
})

it('opens a related aayah and restores the original list on Back when a second read would fail', async () => {
  server.use(
    http.get(
      endpoint,
      () =>
        HttpResponse.json({
          ayah: '1:1',
          view: 'related',
          environment: 'production',
          path: 'related_verses/by_key/1:1',
          items: [
            {
              id: '5',
              title: 'Related passage',
              lang: 'en',
              text: 'Context',
              from: '1:2',
              to: '1:3',
            },
          ],
        }),
      { once: true },
    ),
    http.get(endpoint, () => new HttpResponse(null, { status: 503 })),
    http.get(
      '*/functions/v1/quran-reader/v3/quran-com-content-explorer/details',
      () => new HttpResponse(null, { status: 503 }),
    ),
  )

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Study source' }),
    'related',
  )
  await user.click(await screen.findByRole('button', { name: 'Open 1:2' }))

  expect(await screen.findByText('Aayah 1:2')).toBeVisible()
  expect(screen.queryByText('Context')).toBeNull()

  window.history.back()

  expect(await screen.findByText('1:1:1')).toBeVisible()
  expect(await screen.findByText('Context')).toBeVisible()
})

it('shows a verified note and its API path alongside a missing footnote', async () => {
  server.use(
    http.get(endpoint, () =>
      HttpResponse.json({
        ayah: '1:1',
        view: '95',
        environment: 'production',
        path: 'translations/95/by_ayah/1:1',
        items: [
          {
            id: '95',
            title: 'Commentary',
            lang: 'en',
            text: 'Meaning',
            notes: [
              { id: 17, text: 'Explanation' },
              { id: 18, text: null },
            ],
          },
        ],
      }),
    ),
  )

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Study source' }),
    '95',
  )

  expect(await screen.findByText('Meaning')).toBeVisible()
  expect(screen.getByText('Explanation')).toBeVisible()
  expect(screen.getByText('Footnote unavailable.')).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'API' }))

  expect(screen.getByText('GET /content/api/v4/foot_notes/17')).toBeVisible()
})

it('shares one Arabic tafsir range and its provider path across Explore and API', async () => {
  const read = vi.fn(() =>
    HttpResponse.json({
      ayah: '1:1',
      view: '14',
      environment: 'production',
      path: 'tafsirs/14/by_ayah/1:1',
      items: [
        {
          id: '14',
          title: 'ابن كثير',
          lang: 'ar',
          from: '1:1',
          to: '1:3',
          text: 'تفسير',
        },
      ],
    }),
  )
  server.use(http.get(endpoint, read))

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Study source' }),
    '14',
  )

  expect(await screen.findByText('تفسير')).toHaveAttribute('dir', 'rtl')
  expect(screen.getByText('1:1–1:3')).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'API' }))

  expect(screen.getByLabelText('Study response')).toHaveTextContent('تفسير')
  expect(
    screen.getByText('GET /content/api/v4/tafsirs/14/by_ayah/1:1'),
  ).toBeVisible()
  expect(read).toHaveBeenCalledTimes(1)
})
