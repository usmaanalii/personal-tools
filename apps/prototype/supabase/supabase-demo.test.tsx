import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chapters } from '../quran/quran-fixtures.test-data'
import App from '../src/app/app'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { server } from '../src/test-server'

const config = getSupabaseConfig()
if (!config) throw new Error('Supabase test configuration is missing.')

const chaptersEndpoint = `${config.supabaseUrl}/functions/v1/quran-reader/v3/chapters`

function renderAtPath(path: string) {
  window.history.pushState({}, '', path)
  render(<App />)
}

beforeEach(() => {
  server.use(
    http.get(chaptersEndpoint, () => HttpResponse.json({ items: chapters })),
  )
})

afterEach(() => {
  vi.unstubAllEnvs()
  window.history.pushState({}, '', '/')
})

describe('Supabase demo', () => {
  it('shows a run icon with the visible Call the API label', async () => {
    renderAtPath('/supabase/')

    const run = await screen.findByRole('button', { name: 'Call the API' })

    expect(run).toHaveTextContent('Call the API')
    expect(run.querySelector('svg')).toBeVisible()
  })

  it('shows an error when Supabase configuration is missing', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    renderAtPath('/supabase/')

    const button = await screen.findByRole('button', { name: 'Call the API' })
    await userEvent.click(button)

    expect(
      await screen.findByText(
        'API request failed: The Quran reader is not configured yet.',
      ),
    ).toBeVisible()
    expect(button).toBeEnabled()
  })

  it('shows progress and disables Call the API while waiting for the chapter catalogue', async () => {
    const pending = Promise.withResolvers<void>()
    server.use(
      http.get(chaptersEndpoint, async () => {
        await pending.promise
        return HttpResponse.json({ items: chapters })
      }),
    )

    renderAtPath('/supabase/')
    const button = await screen.findByRole('button', { name: 'Call the API' })

    try {
      await userEvent.click(button)

      expect(button).toBeDisabled()
      expect(screen.getByRole('status')).toHaveTextContent('Calling Supabase…')
      expect(screen.getByRole('status')).toBeVisible()
    } finally {
      pending.resolve()
    }

    expect(await screen.findByText('API request succeeded.')).toBeVisible()
    expect(button).toBeEnabled()
  })

  it('shows the chapter catalogue when Call the API is selected', async () => {
    renderAtPath('/supabase/')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Call the API' }),
    )

    expect(await screen.findByText('API request succeeded.')).toBeVisible()

    const response = screen.getByRole('region', { name: 'Quran chapters' })

    expect(response).toBeVisible()
    expect(response).toHaveTextContent(chapters[0].name)
  })

  it('shows an error and re-enables Call the API when the chapter catalogue cannot be loaded', async () => {
    server.use(
      http.get(chaptersEndpoint, () => new HttpResponse(null, { status: 502 })),
    )

    renderAtPath('/supabase/')
    const button = await screen.findByRole('button', { name: 'Call the API' })

    await userEvent.click(button)

    expect(
      await screen.findByText(
        'API request failed: Quran content is temporarily unavailable. Please try again.',
      ),
    ).toBeVisible()
    expect(button).toBeEnabled()
  })

  it('shows the chapter catalogue when Call the API succeeds after an error', async () => {
    server.use(
      http.get(chaptersEndpoint, () => new HttpResponse(null, { status: 502 })),
    )

    renderAtPath('/supabase/')
    const button = await screen.findByRole('button', { name: 'Call the API' })

    await userEvent.click(button)

    expect(
      await screen.findByText(
        'API request failed: Quran content is temporarily unavailable. Please try again.',
      ),
    ).toBeVisible()

    server.use(
      http.get(chaptersEndpoint, () => HttpResponse.json({ items: chapters })),
    )

    await userEvent.click(button)

    expect(await screen.findByText('API request succeeded.')).toBeVisible()
    const response = screen.getByRole('region', { name: 'Quran chapters' })

    expect(response).toBeVisible()
    expect(response).toHaveTextContent(chapters[0].name)
    expect(
      screen.queryByText(
        'API request failed: Quran content is temporarily unavailable. Please try again.',
      ),
    ).not.toBeInTheDocument()
  })
})

it('shows an error when Call the API receives an invalid chapter catalogue', async () => {
  server.use(http.get(chaptersEndpoint, () => HttpResponse.json({ items: [] })))

  renderAtPath('/supabase/')

  await userEvent.click(
    await screen.findByRole('button', { name: 'Call the API' }),
  )

  expect(
    await screen.findByText(
      'API request failed: Quran content has an unexpected format.',
    ),
  ).toBeVisible()
  expect(screen.queryByText('API request succeeded.')).not.toBeInTheDocument()
})
