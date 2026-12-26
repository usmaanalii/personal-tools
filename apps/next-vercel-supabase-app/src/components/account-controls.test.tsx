import { EmailLinkForm } from '@scratch-pages/ui'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, onTestFinished, vi } from 'vitest'
import { AccountControls } from './account-controls'
import type { EmailLinkAuth } from '@scratch-pages/auth'

it('shows a confirmation after a guest selects Send sign-in link', async () => {
  const actions = {
    signIn: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    requestEmailLink: vi
      .fn<EmailLinkAuth['requestEmailLink']>()
      .mockResolvedValue('accepted'),
  }

  const user = userEvent.setup()
  render(<AccountControls session={{ status: 'guest' }} actions={actions} />)

  const email = screen.getByRole('textbox', { name: 'Email address' })
  expect(email).toHaveAccessibleDescription(/same account/i)
  await user.type(email, 'reader@example.test')
  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

  expect(actions.requestEmailLink).toHaveBeenCalledExactlyOnceWith(
    'reader@example.test',
  )
  expect(await screen.findByText(/if a link can be sent/i)).toBeVisible()
})

it('clears the confirmation and offers Send when the email address changes', async () => {
  const requestLink = vi
    .fn<EmailLinkAuth['requestEmailLink']>()
    .mockResolvedValue('accepted')
  const user = userEvent.setup()
  render(<EmailLinkForm presentation="inline" requestLink={requestLink} />)

  const email = screen.getByRole('textbox', { name: 'Email address' })
  await user.type(email, 'reader@example.test')
  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))
  const confirmation = await screen.findByText(/if a link can be sent/i)

  await user.clear(email)
  await user.type(email, 'another@example.test')

  expect(confirmation).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Send sign-in link' }),
  ).toBeEnabled()
})

it('moves focus into the disclosed email form and restores it on cancellation', async () => {
  const requestEmailLink = vi.fn<EmailLinkAuth['requestEmailLink']>()
  const user = userEvent.setup()
  render(<EmailLinkForm requestLink={requestEmailLink} />)
  const open = screen.getByRole('button', { name: 'Sign in with email' })

  await user.click(open)
  const email = screen.getByRole('textbox', { name: 'Email address' })
  expect(email).toHaveFocus()
  await user.type(email, 'reader@example.test')
  await user.click(screen.getByRole('button', { name: 'Cancel' }))

  expect(open).toHaveFocus()
  expect(screen.queryByRole('textbox', { name: 'Email address' })).toBeNull()
  expect(requestEmailLink).not.toHaveBeenCalled()
})

it('keeps focus on the page link when a disclosed email request finishes', async () => {
  const pending =
    Promise.withResolvers<
      Awaited<ReturnType<EmailLinkAuth['requestEmailLink']>>
    >()

  const user = userEvent.setup()
  render(
    <>
      <EmailLinkForm requestLink={() => pending.promise} />

      <a href="/">Home</a>
    </>,
  )

  await user.click(screen.getByRole('button', { name: 'Sign in with email' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Email address' }),
    'reader@example.test',
  )
  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))
  const home = screen.getByRole('link', { name: 'Home' })
  home.focus()
  expect(home).toHaveFocus()

  pending.resolve('accepted')

  expect(await screen.findByText(/if a link can be sent/i)).toBeVisible()
  expect(home).toHaveFocus()
})

it('announces that the email request is pending and disables sending again', async () => {
  const pending =
    Promise.withResolvers<
      Awaited<ReturnType<EmailLinkAuth['requestEmailLink']>>
    >()

  const actions = {
    signIn: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    requestEmailLink: vi.fn(() => pending.promise),
  }

  const user = userEvent.setup()
  render(<AccountControls session={{ status: 'guest' }} actions={actions} />)

  await user.type(
    screen.getByRole('textbox', { name: 'Email address' }),
    'reader@example.test',
  )
  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

  expect(screen.getByText('Sending sign-in link…')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Send sign-in link' }),
  ).toBeDisabled()
  expect(actions.requestEmailLink).toHaveBeenCalledTimes(1)

  pending.resolve('accepted')
  expect(await screen.findByText(/if a link can be sent/i)).toBeVisible()
})

it('keeps the email address and offers a retry after throttling', async () => {
  const actions = {
    signIn: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    requestEmailLink: vi
      .fn<EmailLinkAuth['requestEmailLink']>()
      .mockResolvedValueOnce('rate-limited')
      .mockResolvedValue('accepted'),
  }

  const user = userEvent.setup()
  render(<AccountControls session={{ status: 'guest' }} actions={actions} />)

  const email = screen.getByRole('textbox', { name: 'Email address' })
  await user.type(email, 'reader@example.test')
  const send = screen.getByRole('button', { name: 'Send sign-in link' })
  await user.click(send)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    /too many requests/i,
  )
  expect(email).toHaveValue('reader@example.test')
  await user.click(send)
  expect(
    await screen.findByRole('button', { name: 'Resend sign-in link' }),
  ).toBeEnabled()
})

it('clears the email sign-in error and shows a confirmation after retrying', async () => {
  const email = 'reader@example.test'
  const actions = {
    signIn: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    requestEmailLink: vi
      .fn<EmailLinkAuth['requestEmailLink']>()
      .mockRejectedValueOnce(new Error('provider detail'))
      .mockResolvedValueOnce('accepted'),
  }

  const user = userEvent.setup()
  render(<AccountControls session={{ status: 'guest' }} actions={actions} />)

  await user.type(screen.getByRole('textbox', { name: 'Email address' }), email)
  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not send a sign-in link. Try again.',
  )
  expect(screen.queryByText('provider detail')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

  expect(await screen.findByText(/if a link can be sent/i)).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(actions.requestEmailLink).toHaveBeenCalledTimes(2)
  expect(actions.requestEmailLink).toHaveBeenLastCalledWith(email)
})

it('shows an offline message and confirms the sign-in link request after an online retry', async () => {
  const online = vi
    .spyOn(window.navigator, 'onLine', 'get')
    .mockReturnValue(false)

  onTestFinished(() => online.mockRestore())
  const email = 'reader@example.test'
  const actions = {
    signIn: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    requestEmailLink: vi
      .fn<EmailLinkAuth['requestEmailLink']>()
      .mockResolvedValue('accepted'),
  }

  const user = userEvent.setup()
  render(<AccountControls session={{ status: 'guest' }} actions={actions} />)

  await user.type(screen.getByRole('textbox', { name: 'Email address' }), email)
  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/you’re offline/i)
  expect(actions.requestEmailLink).not.toHaveBeenCalled()

  online.mockReturnValue(true)
  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

  expect(actions.requestEmailLink).toHaveBeenCalledExactlyOnceWith(email)
  expect(await screen.findByText(/if a link can be sent/i)).toBeVisible()
})

it('shows Opening Google… and disables sign-in after pressing Enter', async () => {
  const pending = Promise.withResolvers<void>()
  const actions = {
    signIn: vi.fn(() => pending.promise),
    signOut: vi.fn(async () => {}),
  }

  const user = userEvent.setup()
  render(<AccountControls session={{ status: 'guest' }} actions={actions} />)

  await user.tab()
  expect(
    screen.getByRole('button', { name: 'Sign in with Google' }),
  ).toHaveFocus()
  await user.keyboard('{Enter}')

  expect(screen.getByRole('button', { name: 'Opening Google…' })).toBeDisabled()
  expect(screen.getByRole('status')).toHaveTextContent('Opening Google…')
  expect(actions.signIn).toHaveBeenCalledTimes(1)
  pending.resolve()
})

it('renders the Google sign-in artwork inside the labelled button', () => {
  render(<AccountControls session={{ status: 'guest' }} />)

  const button = screen.getByRole('button', { name: 'Sign in with Google' })

  expect(
    within(button).getByRole('img', { name: 'Sign in with Google' }),
  ).toBeVisible()
})

it('offers a retry when starting Google sign-in fails', async () => {
  const actions = {
    signIn: vi.fn(async () => {}).mockRejectedValueOnce(new Error('offline')),
    signOut: vi.fn(async () => {}),
  }

  const user = userEvent.setup()
  render(<AccountControls session={{ status: 'guest' }} actions={actions} />)

  await user.click(screen.getByRole('button', { name: 'Sign in with Google' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not open Google. Try again.',
  )
  await user.click(screen.getByRole('button', { name: 'Sign in with Google' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(actions.signIn).toHaveBeenCalledTimes(2)
})

it('shows the cancellation or denial message and enables Sign in with Google', () => {
  render(<AccountControls session={{ status: 'guest' }} callback="denied" />)

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Google sign-in was cancelled or denied.',
  )
  expect(
    screen.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeEnabled()
})

it('offers a new link when an email sign-in link has expired', () => {
  render(
    <AccountControls session={{ status: 'guest' }} callback="link-expired" />,
  )

  expect(screen.getByRole('alert')).toHaveTextContent(
    'This sign-in link is invalid or expired. Request a new link.',
  )
  expect(
    screen.getByRole('button', { name: 'Send sign-in link' }),
  ).toBeEnabled()
})
