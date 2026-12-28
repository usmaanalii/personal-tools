import userEvent from '@testing-library/user-event'
import { screen } from '@testing-library/react'
import { http } from 'msw'
import { afterEach, vi } from 'vitest'
import { renderAtPath } from '../src/app/test-utils/render-at-path'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'fonts')
  window.history.replaceState(null, '', '/')
})

export function openExplorer() {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  renderAtPath(`${import.meta.env.BASE_URL}quran-com-content-explorer/`)

  return user
}

export async function openFirstAayah(user: ReturnType<typeof openExplorer>) {
  const marker = await screen.findByRole('button', { name: 'Aayah 1:1' })
  marker.focus()
  await user.keyboard('{Enter}')
}
