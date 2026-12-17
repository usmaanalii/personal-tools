import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi } from 'vitest'
import {
  getQulAssetUrl,
  fontIntegrity,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import MushafInteractionLab from './mushaf-interaction-lab'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'fonts')
})

it('independently toggles two Arabic words and clears the remaining highlight', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  const firstWord = { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' }
  const secondWord = { glyph: '', ref: '1:1:2', text: 'ٱللَّهِ' }
  const request = vi.fn(() =>
    HttpResponse.json({
      page: 1,
      fontIntegrity,
      lines: [
        { type: 'ayah', centered: true, tokens: [firstWord, secondWord] },
      ],
    }),
  )
  server.use(http.get(getQulAssetUrl('p1.json'), request))
  render(<MushafInteractionLab />)

  const first = await screen.findByRole('button', { name: firstWord.text })
  const second = screen.getByRole('button', { name: secondWord.text })
  first.focus()
  await user.keyboard('{Enter}')
  await user.click(second)

  expect(first).toHaveAttribute('aria-pressed', 'true')
  expect(second).toHaveAttribute('aria-pressed', 'true')

  await user.click(first)

  expect(first).toHaveAttribute('aria-pressed', 'false')
  expect(second).toHaveAttribute('aria-pressed', 'true')

  const clear = screen.getByRole('button', { name: 'Clear highlights' })
  await user.click(clear)

  expect(second).toHaveAttribute('aria-pressed', 'false')
  expect(clear).toHaveFocus()
  expect(request).toHaveBeenCalledTimes(1)
})
