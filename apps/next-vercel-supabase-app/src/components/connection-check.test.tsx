import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it } from 'vitest'
import { opening } from '../test/chapters'
import { server } from '../test/server'
import { ConnectionLab } from './connection-lab'

afterEach(() => {
  sessionStorage.clear()
})

function renderPageWithUser() {
  const user = userEvent.setup()
  render(<ConnectionLab />)
  return user
}

it('shows the ready message before checking the connection', () => {
  renderPageWithUser()

  expect(screen.getByRole('status')).toHaveTextContent('Ready when you are.')
  expect(screen.getByRole('status')).toBeVisible()
})

it('offers an icon-only Check again action after a successful connection', async () => {
  server.use(
    http.get('/api/supabase', () => HttpResponse.json({ chapters: [opening] })),
  )

  const user = renderPageWithUser()

  await user.click(screen.getByRole('button', { name: 'Check connection' }))

  const refresh = await screen.findByRole('button', { name: 'Check again' })

  expect(refresh).not.toHaveTextContent(/\S/)
  expect(refresh.querySelector('svg')).toBeVisible()
})

it('lists the returned chapter after Check connection', async () => {
  server.use(
    http.get('/api/supabase', () => HttpResponse.json({ chapters: [opening] })),
  )

  const user = renderPageWithUser()

  await user.click(screen.getByRole('button', { name: 'Check connection' }))

  expect(
    await screen.findByRole('button', { name: 'Check again' }),
  ).toBeEnabled()
  expect(screen.getByRole('listitem')).toHaveTextContent(opening.name)
  expect(screen.getByRole('status')).toBeVisible()
})

it('shows a labelled retry icon and clears the connection error on success', async () => {
  server.use(
    http.get('/api/supabase', () =>
      HttpResponse.json({ error: 'Backend unavailable' }, { status: 502 }),
    ),
  )

  const user = renderPageWithUser()

  await user.click(screen.getByRole('button', { name: 'Check connection' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load Quran chapters. Please try again.',
  )
  expect(screen.getByRole('alert')).toBeVisible()

  server.use(
    http.get('/api/supabase', () => HttpResponse.json({ chapters: [opening] })),
  )

  const retry = screen.getByRole('button', { name: 'Try again' })

  expect(retry.querySelector('svg')).toBeVisible()
  expect(retry).toHaveTextContent('Try again')

  await user.click(retry)
  await screen.findByRole('button', { name: 'Check again' })

  expect(screen.getByRole('listitem')).toHaveTextContent(opening.name)
  expect(screen.getByRole('status')).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('shows progress and disables repeated submission when Enter activates Check connection', async () => {
  const pending = Promise.withResolvers<void>()
  server.use(
    http.get('/api/supabase', async () => {
      await pending.promise
      return HttpResponse.json({ chapters: [opening] })
    }),
  )

  const user = renderPageWithUser()

  await user.tab()

  expect(screen.getByRole('button', { name: 'Check connection' })).toHaveFocus()

  try {
    await user.keyboard('{Enter}')

    expect(
      await screen.findByRole('button', { name: 'Checking connection…' }),
    ).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Waiting for Supabase…',
    )
    expect(screen.getByRole('status')).toBeVisible()
  } finally {
    pending.resolve()
  }

  expect(
    await screen.findByRole('button', { name: 'Check again' }),
  ).toBeEnabled()
  expect(screen.getByRole('listitem')).toHaveTextContent(opening.name)
  expect(screen.getByRole('status')).toBeVisible()
})

it('offers Try again when Check connection cannot read the chapter catalogue', async () => {
  server.use(
    http.get('/api/supabase', () => HttpResponse.json({ chapters: [] })),
  )

  const user = renderPageWithUser()

  await user.click(screen.getByRole('button', { name: 'Check connection' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load Quran chapters. Please try again.',
  )
  expect(screen.getByRole('alert')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
})

it('shows the Supabase configuration error after Check connection', async () => {
  server.use(
    http.get('/api/supabase', () => new HttpResponse(null, { status: 503 })),
  )

  const user = renderPageWithUser()
  await user.click(screen.getByRole('button', { name: 'Check connection' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Supabase is not configured.',
  )
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
})
