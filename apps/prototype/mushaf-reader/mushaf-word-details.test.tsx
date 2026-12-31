import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi } from 'vitest'
import { server } from '../src/test-server'
import { renderAtPath } from '../src/app/test-utils/render-at-path'
import { serveOpeningStudy } from '../src/features/quran/test-utils/study'
import { buildSwitchableReaderAuth } from '../quran-vocabulary-tracker/test-utils/vocabulary-learning'
import {
  getQulAssetUrl,
  fontIntegrity,
  buildFontResponse,
  buildQulPageResponse,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import MushafReader from './mushaf-reader'
import '../src/features/mushaf/test-digital-khatt'

import { goToPage, resetMushafReader } from './test-utils/mushaf-reading'

afterEach(resetMushafReader)

it('shows the saved translation and tafsir for the selected aayah only when opened from the word strip', async () => {
  const user = userEvent.setup()
  const { auth } = buildSwitchableReaderAuth()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  serveOpeningStudy()
  renderAtPath('/personal-tools/mushaf-reader/', {
    ...auth,
    reading: {
      load: async () => ({
        edition: 'qul-1405h',
        layout: 'strict',
        sources: { translation: '20', tafsir: '14' },
      }),
      save: async () => {},
    },
  })

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

  const strip = within(screen.getByRole('region', { name: 'Selected word' }))
  expect(screen.queryByRole('dialog')).toBeNull()

  await user.click(
    strip.getByRole('button', { name: 'Translation and tafsir' }),
  )

  const panel = within(
    screen.getByRole('dialog', { name: 'Translation and tafsir' }),
  )
  expect(panel.getByText('Aayah 1:1 · Quran Foundation')).toBeVisible()
  expect(await panel.findByText('Translation for 1:1')).toBeVisible()
  expect(await panel.findByText('تفسير 1:1')).toBeVisible()
})

it('offers resizing only in Adaptive and removes it when restoring the strict profile layout', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))

  expect(screen.queryByRole('button', { name: /Reading settings/ })).toBeNull()
  expect(screen.queryByRole('combobox', { name: 'Reading layout' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Page menu' }))
  const sheet = within(screen.getByRole('dialog', { name: 'Menu' }))
  const settings = sheet.getByRole('button', {
    name: 'Reading settings Strict Mushaf',
  })
  await user.click(settings)

  expect(sheet.queryByRole('slider')).toBeNull()

  await user.click(sheet.getByRole('button', { name: 'Adaptive' }))

  await user.click(sheet.getByRole('button', { name: 'Increase text size' }))

  expect(sheet.getByRole('slider', { name: 'Text size' })).toHaveValue('110')
  expect(settings).toHaveAccessibleName('Reading settings Adaptive')

  await user.click(sheet.getByRole('button', { name: 'Reset' }))

  expect(sheet.getByRole('slider', { name: 'Text size' })).toHaveValue('100')

  await user.click(
    sheet.getByRole('button', { name: 'Use profile setting (Strict Mushaf)' }),
  )

  expect(sheet.queryByRole('slider')).toBeNull()
  expect(settings).toHaveAccessibleName('Reading settings Strict Mushaf')

  await user.click(sheet.getByRole('button', { name: 'Done' }))

  expect(screen.queryByText('100%')).toBeNull()
  expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull()
})

it('closes word details when the selected word is activated again', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)

  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
  await user.click(word)
  await user.click(word)

  expect(
    screen.queryByRole('region', { name: 'Selected word' }),
  ).not.toBeInTheDocument()
  expect(word).toHaveAttribute('aria-pressed', 'false')
})

it('returns focus to the selected word after showing its Arabic text and reference', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)

  const page = await screen.findByRole('region', { name: 'Page 1' })
  const word = within(page).getByRole('button', { name: 'بِسۡمِ' })
  expect(within(page).getAllByRole('button')).toEqual([
    word,
    within(page).getByRole('button', { name: 'Aayah 1:1' }),
  ])
  expect(word).toHaveAttribute('aria-pressed', 'false')

  word.focus()
  await user.keyboard('{Enter}')

  const details = screen.getByRole('region', { name: 'Selected word' })
  expect(within(details).getByText('1:1:1')).toBeVisible()
  expect(within(details).getByText('بِسۡمِ')).toHaveAttribute('lang', 'ar')
  expect(word).toHaveAttribute('aria-pressed', 'true')
  expect(
    within(details).getByRole('button', { name: 'Close word details' }),
  ).toHaveFocus()

  await user.keyboard('{Escape}')

  expect(details).not.toBeInTheDocument()
  expect(word).toHaveFocus()
  expect(word).toHaveAttribute('aria-pressed', 'false')
})

it('returns focus from the guest source panel to the strip and then to the selected word on Escape', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
  await user.click(word)
  const trigger = screen.getByRole('button', { name: 'Translation and tafsir' })

  await user.click(trigger)

  expect(screen.getByRole('combobox', { name: 'Translation' })).toHaveValue('')
  expect(screen.getByRole('combobox', { name: 'Tafsir' })).toHaveValue('')

  await user.keyboard('{Escape}')

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(trigger).toHaveFocus()
  expect(word).toHaveAttribute('aria-pressed', 'true')

  await user.keyboard('{Escape}')

  expect(word).toHaveFocus()
  expect(word).toHaveAttribute('aria-pressed', 'false')
})

it('keeps the page number focused while typing after keyboard word selection', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<MushafReader />)
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })

  word.focus()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  const input = screen.getByRole('spinbutton', { name: 'Page number' })
  await user.clear(input)
  await user.keyboard('123')

  expect(input).toHaveFocus()
  expect(input).toHaveValue(123)
})

it('keeps headings and basmallah outside the selectable words on the last page', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('p604.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p604.json'), () =>
      HttpResponse.json({
        page: 604,
        fontIntegrity,
        lines: [
          { type: 'surah_name', centered: true, surah: 112 },
          { type: 'basmallah', centered: true },
          {
            type: 'ayah',
            centered: true,
            tokens: [
              { glyph: '', ref: '112:1:1', text: 'قُلۡ' },
              { glyph: '', ref: null, text: '١' },
            ],
          },
        ],
      }),
    ),
  )
  render(<MushafReader />)
  await goToPage(user, 604)
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()

  const page = await screen.findByRole('region', { name: 'Page 604' })
  expect(within(page).getByRole('heading', { level: 2 })).toHaveTextContent(
    'الإخلاص',
  )
  expect(within(page).getByText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ')).toBeVisible()
  expect(within(page).getAllByRole('button')).toEqual([
    within(page).getByRole('button', { name: 'قُلۡ' }),
    within(page).getByRole('button', { name: 'Aayah 112:1' }),
  ])
})

it('opens page 187 directly at At-Tawbah', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  const requestedFirstPage = vi.fn(buildQulPageResponse)
  server.use(
    http.get(getQulAssetUrl('p1.json'), requestedFirstPage),
    http.get(getQulAssetUrl('p187.json'), () =>
      HttpResponse.json({
        page: 187,
        fontIntegrity,
        lines: [
          { type: 'surah_name', centered: true, surah: 9 },
          {
            type: 'ayah',
            centered: false,
            tokens: [{ glyph: '', text: 'قَالُواْ', ref: '9:1:1' }],
          },
        ],
      }),
    ),
    http.get(getQulAssetUrl('p187.woff2'), buildFontResponse),
  )
  window.history.replaceState(null, '', '?page=187')
  render(<MushafReader />)

  const page = await screen.findByRole('region', { name: 'Page 187' })
  expect(within(page).getByRole('heading', { level: 2 })).toHaveTextContent(
    'التوبة',
  )
  expect(
    within(page).queryByText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'),
  ).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Show page controls' }))
  expect(screen.getByRole('spinbutton', { name: 'Page number' })).toHaveValue(
    187,
  )
  expect(requestedFirstPage).not.toHaveBeenCalled()
})
