import { cleanup, render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi } from 'vitest'
import { server } from '../../test-server'
import { MushafPage } from './mushaf-page'
import {
  asset,
  fontResponse,
  pageResponse,
  supportPageFont,
} from './mushaf.test-data'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'fonts')
})

it('renders readable Arabic in an embedded, read-only page', async () => {
  supportPageFont()
  server.use(http.get(asset('p1.json'), pageResponse))
  render(<MushafPage number={1} />)

  const reading = await screen.findByRole('region', { name: 'Mushaf page 1' })
  expect(reading).toHaveAttribute('lang', 'ar')
  expect(reading).toHaveAttribute('dir', 'rtl')
  expect(within(reading).getByText('بِسۡمِ')).toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(window.location.search).toBe('')
})

it('shares concurrent page requests and keeps the font until both readers leave', async () => {
  const fonts = supportPageFont()
  const requested = vi.fn(pageResponse)
  server.use(http.get(asset('p1.json'), requested))
  const first = render(<MushafPage number={1} />)
  const second = render(<MushafPage number={1} />)

  await within(first.container).findByRole('region', { name: 'Mushaf page 1' })
  await within(second.container).findByRole('region', { name: 'Mushaf page 1' })
  expect(requested).toHaveBeenCalledTimes(1)
  expect(fonts.size).toBe(1)

  first.unmount()

  expect(screen.getByRole('region', { name: 'Mushaf page 1' })).toBeVisible()
  expect(fonts.size).toBe(1)

  second.unmount()

  expect(fonts.size).toBe(0)
})

it('loads both assets from a supplied directory', async () => {
  supportPageFont()
  const directory = new URL('/catalogue/qul/', window.location.origin)
  server.use(
    http.get(new URL('p1.json', directory).href, pageResponse),
    http.get(new URL('p1.woff2', directory).href, fontResponse),
    http.get(asset('p1.json'), () => new HttpResponse(null, { status: 404 })),
  )
  render(<MushafPage number={1} assetBaseUrl={directory.href} />)

  expect(
    await screen.findByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()
})
