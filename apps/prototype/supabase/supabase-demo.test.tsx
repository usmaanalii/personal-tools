import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../src/app/app'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { server } from '../src/test-server'

const config = getSupabaseConfig()
if (!config) throw new Error('Supabase test configuration is missing.')

const helloEndpoint = `${config.supabaseUrl}/functions/v1/hello`

function renderAtPath(path: string) {
  window.history.pushState({}, '', path)
  render(<App />)
}

beforeEach(() => {
  server.use(
    http.get(helloEndpoint, () =>
      HttpResponse.json({ message: 'Hello from Supabase!', ok: true }),
    ),
  )
})

afterEach(() => window.history.pushState({}, '', '/'))

describe('Supabase demo', () => {
  it('shows progress and disables Call the API while waiting for the greeting', async () => {
    const pending = Promise.withResolvers<void>()
    server.use(
      http.get(helloEndpoint, async () => {
        await pending.promise
        return HttpResponse.json({ message: 'Hello from Supabase!', ok: true })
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

  it('shows the greeting when Call the API is selected', async () => {
    renderAtPath('/supabase/')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Call the API' }),
    )

    expect(await screen.findByText('API request succeeded.')).toBeVisible()

    const response = screen.getByRole('region', { name: 'API response' })

    expect(response).toBeVisible()
    expect(response).toHaveTextContent('"Hello from Supabase!"')
  })

  it('shows an error and re-enables Call the API when the greeting cannot be loaded', async () => {
    server.use(
      http.get(helloEndpoint, () =>
        HttpResponse.json({ error: 'Network unavailable' }, { status: 503 }),
      ),
    )

    renderAtPath('/supabase/')
    const button = await screen.findByRole('button', { name: 'Call the API' })

    await userEvent.click(button)

    expect(
      await screen.findByText('API request failed: Network unavailable'),
    ).toBeVisible()
    expect(button).toBeEnabled()
  })

  it('shows the greeting when Call the API succeeds after an error', async () => {
    const error = 'Network unavailable'
    const greeting = 'Hello from Supabase!'
    server.use(
      http.get(helloEndpoint, () =>
        HttpResponse.json({ error }, { status: 503 }),
      ),
    )

    renderAtPath('/supabase/')
    const button = await screen.findByRole('button', { name: 'Call the API' })

    await userEvent.click(button)

    expect(
      await screen.findByText(`API request failed: ${error}`),
    ).toBeVisible()

    server.use(
      http.get(helloEndpoint, () =>
        HttpResponse.json({ message: greeting, ok: true }),
      ),
    )

    await userEvent.click(button)

    expect(await screen.findByText('API request succeeded.')).toBeVisible()
    const response = screen.getByRole('region', { name: 'API response' })

    expect(response).toBeVisible()
    expect(response).toHaveTextContent(greeting)
    expect(
      screen.queryByText(`API request failed: ${error}`),
    ).not.toBeInTheDocument()
  })
})

it('shows an error when Call the API receives an invalid greeting', async () => {
  server.use(
    http.get(helloEndpoint, () =>
      HttpResponse.json({ ok: false, message: 'Not a success' }),
    ),
  )

  renderAtPath('/supabase/')

  await userEvent.click(
    await screen.findByRole('button', { name: 'Call the API' }),
  )

  expect(
    await screen.findByText(
      'API request failed: The API returned an unexpected response.',
    ),
  ).toBeVisible()
  expect(screen.queryByText('API request succeeded.')).not.toBeInTheDocument()
})
