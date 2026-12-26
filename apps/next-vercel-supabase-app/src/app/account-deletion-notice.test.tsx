import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import Home from './page'

it.each([
  [
    'unavailable',
    'We couldn’t verify this deletion link. Request a new link from Profile later.',
  ],
  [
    'rate-limited',
    'Too many verification attempts. Wait before requesting a new link from Profile.',
  ],
])(
  'shows recovery advice for a %s deletion callback',
  async (deletion, message) => {
    vi.stubEnv('ACCOUNT_DELETION_ENABLED', 'true')
    const searchParams = Promise.resolve({ deletion })

    render(await Home({ params: Promise.resolve({}), searchParams }))

    expect(screen.getByRole('alert')).toHaveTextContent(message)
  },
)
