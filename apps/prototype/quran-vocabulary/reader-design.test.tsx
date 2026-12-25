import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import {
  buildQulPageResponse,
  buildFontResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import { ReaderDesign } from './reader-design'

function renderDesign(navigation: 'reader' | 'destinations' = 'reader') {
  mockPageFontAndGetRegistry()
  const prototype = HTMLDialogElement.prototype
  Object.assign(prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true
    },
    close(this: HTMLDialogElement) {
      this.open = false
    },
  })

  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
    Reflect.deleteProperty(prototype, 'showModal')
    Reflect.deleteProperty(prototype, 'close')
  })

  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  render(<ReaderDesign navigation={navigation} />)
}

it('restores the word panel when the reader cancels search', async () => {
  const user = userEvent.setup()
  renderDesign()
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })

  await user.click(word)
  const lookup = screen.getByRole('dialog', { name: 'Word meaning' })
  await user.click(within(lookup).getByRole('button', { name: 'Search Quran' }))

  expect(screen.queryByRole('dialog', { name: 'Word meaning' })).toBeNull()
  expect(
    screen.getByRole('searchbox', { name: 'Search the Quran' }),
  ).toHaveFocus()

  await user.click(screen.getByRole('button', { name: 'Close Find' }))

  expect(screen.getByRole('dialog', { name: 'Word meaning' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Close word meaning' }))
  expect(word).toHaveFocus()
})

it('opens an aayah from icon-only search and restores the query on return', async () => {
  const user = userEvent.setup()
  renderDesign()

  const search = screen.getByRole('button', { name: 'Search' })

  expect(search.querySelector('svg')).toBeVisible()
  expect(search).toHaveTextContent(/^$/)

  await user.click(search)
  await user.type(screen.getByRole('searchbox'), '1:3')
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: /Al-Fatihah.*1:3/,
    }),
  )

  expect(screen.getByRole('status')).toHaveTextContent('Showing Al-Fatihah 1:3')
  expect(screen.queryByRole('searchbox')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Back to results' }))

  expect(screen.getByRole('searchbox')).toHaveValue('1:3')
  expect(screen.getByRole('searchbox')).not.toHaveFocus()
})

it('opens the chapter index from the reader location', async () => {
  const user = userEvent.setup()
  renderDesign()

  await user.click(
    screen.getByRole('button', { name: 'Browse from Al-Fatihah' }),
  )

  const find = screen.getByRole('dialog', { name: 'Find' })
  expect(within(find).getByRole('button', { name: /Al-Baqarah/ })).toBeVisible()
  expect(within(find).queryByRole('searchbox')).toBeNull()
})

it('groups learned words under their Arabic roots', async () => {
  const user = userEvent.setup()
  renderDesign('destinations')

  await user.click(screen.getByRole('button', { name: 'Words' }))
  await user.click(screen.getByRole('button', { name: 'By root' }))

  const mercy = screen.getByRole('region', { name: 'Root ر ح م' })
  expect(within(mercy).getByText('The Most Compassionate')).toBeVisible()
  expect(within(mercy).getByText('The Most Merciful')).toBeVisible()
  expect(within(mercy).queryByText('The Book')).toBeNull()
})

it('returns to page one with the reader footer controls', async () => {
  const user = userEvent.setup()
  renderDesign()
  server.use(
    http.get(getQulAssetUrl('p2.json'), async () => {
      const fixture = await buildQulPageResponse().json()

      return Response.json({ ...fixture, page: 2 })
    }),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
  )

  await user.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByRole('button', { name: 'Page 2' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Previous page' }))

  expect(screen.getByRole('button', { name: 'Page 1' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
})

it('adds the selected word to the sample library', async () => {
  const user = userEvent.setup()
  renderDesign('destinations')
  const word = await screen.findByRole('button', { name: 'بِسۡمِ' })

  await user.click(word)
  await user.click(screen.getByRole('button', { name: 'Mark as known' }))
  await user.click(screen.getByRole('button', { name: 'Close word meaning' }))
  await user.click(screen.getByRole('button', { name: 'Words' }))

  const library = screen.getByRole('dialog', { name: 'Learned words' })
  expect(within(library).getByText('In the name')).toBeVisible()
})
