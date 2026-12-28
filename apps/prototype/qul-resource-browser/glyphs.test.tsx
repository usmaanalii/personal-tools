import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi } from 'vitest'
import {
  mockPageFontAndGetRegistry,
  buildQulPageResponse,
  getQulAssetUrl,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import { Downloads } from '../src/features/qul/downloads'

afterEach(() => {
  vi.unstubAllGlobals()
})

async function openGlyph(text: string) {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(
    http.get('*/data/qul/downloads/library/index.json', () =>
      HttpResponse.json([57]),
    ),
    http.get('*/data/qul/downloads/library/57/1.json', () =>
      HttpResponse.json({ '1:1:1': { text } }),
    ),
    http.get('*/data/qul/downloads/library/238/1.json', () =>
      HttpResponse.json({ '1': { font: '1.woff2', source: 'p1.woff2' } }),
    ),
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
  )

  render(<Downloads reference="1:1:1" />)
  await user.click(screen.getByRole('button', { name: 'Browse downloads' }))
  await user.selectOptions(await screen.findByLabelText('Resource'), '57')
}

it('warns about mismatched glyphs and keeps the source available', async () => {
  await openGlyph('')

  expect(await screen.findByText(/Glyphs differ/)).toBeVisible()
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
  expect(screen.getByText('Original record')).toBeVisible()
})

it('renders the selected glyph with its page font and spoken Arabic label', async () => {
  await openGlyph('')

  const glyph = await screen.findByRole('img', { name: 'بِسۡمِ' })
  expect(glyph).toHaveTextContent('')
  expect(glyph.style.fontFamily).toContain('qul-sample-238-1')
})
