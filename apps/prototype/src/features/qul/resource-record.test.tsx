import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { getSource } from './catalogue'
import { ResourceRecord } from './resource-record'

it('identifies a grouped tafsir with no commentary and keeps its source accessible', async () => {
  const user = userEvent.setup()
  const record = { text: '<div></div>', ayah_keys: ['2:119', '2:120', '2:121'] }

  render(
    <ResourceRecord
      resource={getSource('adwa-al-bayan')}
      record={record}
      aayah="2:120"
    />,
  )
  await user.click(screen.getByText('Original record'))

  expect(screen.getByText('Tafsir · 2:119 – 2:121')).toBeVisible()
  expect(
    screen.getByText('No commentary text in this download for 2:120.'),
  ).toBeVisible()
  expect(screen.getByLabelText('Source JSON')).toHaveValue(
    JSON.stringify(record, null, 2),
  )
})

it('shows the passage covered by a theme', () => {
  const record = { surah_number: 2, ayah_from: 120, ayah_to: 121 }

  render(
    <ResourceRecord
      resource={getSource('ayah-theme')}
      record={record}
      aayah="2:120"
    >
      Theme
    </ResourceRecord>,
  )

  expect(screen.getByText('Theme · 2:120–121')).toBeVisible()
})

it('labels the Arabic aayah with its reference and word count', () => {
  const record = { verse_key: '2:1', words_count: 1 }

  render(
    <ResourceRecord resource={getSource('ayah')} record={record} aayah="2:1">
      الٓمٓ
    </ResourceRecord>,
  )

  expect(screen.getByText('2:1 · 1 word')).toBeVisible()
})

it('expands a line of the layout to reveal its alignment and word IDs', async () => {
  const user = userEvent.setup()
  const record = [
    { line_number: 1, line_type: 'surah_name', surah_number: 2 },
    { line_number: 2, line_type: 'basmallah' },
    {
      line_number: 3,
      line_type: 'ayah',
      is_centered: 1,
      first_word_id: 37,
      last_word_id: 44,
    },
  ]

  render(
    <ResourceRecord
      resource={getSource('kfgqpc-v1-layout-1405h-print')}
      record={record}
      aayah="2:120"
    />,
  )
  await user.click(screen.getByText('8 words'))

  expect(screen.getByText('Surah 2')).toBeVisible()
  expect(screen.getByText('Bismillah')).toBeVisible()
  expect(screen.getByText('Centered · Word IDs 37–44')).toBeVisible()
})

it('labels the sajdah and its classification at the source aayah', () => {
  const record = {
    sajdah_number: 1,
    sajdah_type: 'optional',
    verse_key: '7:206',
  }

  render(
    <ResourceRecord
      resource={getSource('sajda')}
      record={record}
      aayah="7:206"
    />,
  )

  expect(screen.getByRole('heading', { name: 'Sajdah 1' })).toBeVisible()
  expect(screen.getByText('7:206 · Optional')).toBeVisible()
})

it('lists the topics once per label with the selected reference', () => {
  render(
    <ResourceRecord
      resource={getSource('topics')}
      record={['Faith', 'Guidance', 'Faith']}
      aayah="2:120"
    />,
  )

  expect(screen.getByRole('list', { name: 'Topics for 2:120' })).toBeVisible()
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getByText('Faith')).toBeVisible()
})

it('shows similarity coverage and the matched aayah', () => {
  const record = [
    {
      matched_ayah_key: '2:47',
      coverage: 100,
      matched_words_count: 11,
      score: 100,
    },
  ]

  render(
    <ResourceRecord
      resource={getSource('similar-ayah')}
      record={record}
      aayah="2:122"
    />,
  )

  expect(screen.getByText('2:47')).toBeVisible()
  expect(screen.getByText('11 matching words')).toBeVisible()
  expect(screen.getByText('100% coverage')).toBeVisible()
})

it('opens the other word positions for a recurring phrase', async () => {
  const user = userEvent.setup()
  const record = [
    {
      id: 50,
      count: 2,
      ayahs: 2,
      surahs: 1,
      ayah: { '2:23': [[15, 17]], '2:107': [[11, 13]] },
    },
  ]

  render(
    <ResourceRecord
      resource={getSource('mutashabihat-ul-quran')}
      record={record}
      aayah="2:23"
    />,
  )
  await user.click(screen.getByText('All locations'))

  expect(screen.getByText('Words 15–17')).toBeVisible()
  expect(screen.getByText('2:107')).toBeVisible()
  expect(screen.getByText('11–13')).toBeVisible()
})

it('pairs Arabic and English surah names with revelation details', () => {
  const record = {
    id: 2,
    name: 'Al-Baqarah',
    name_arabic: 'البقرة',
    verses_count: 286,
    revelation_place: 'madinah',
    revelation_order: 87,
  }

  render(
    <ResourceRecord
      resource={getSource('surah-names')}
      aayah="2:120"
      record={record}
    />,
  )

  expect(screen.getByText('البقرة')).toHaveAttribute('lang', 'ar')
  expect(screen.getByText('Al-Baqarah')).toBeVisible()
  expect(screen.getByText('Madinah · 87th in revelation order')).toBeVisible()
})
