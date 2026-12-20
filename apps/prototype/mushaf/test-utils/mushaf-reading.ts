import { cleanup, screen } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

export async function goToPage(
  user: ReturnType<typeof userEvent.setup>,
  number: number,
) {
  const toggle = screen.queryByRole('button', { name: 'Show page controls' })
  if (toggle) await user.click(toggle)
  const input = screen.getByRole('spinbutton', { name: 'Page number' })
  await user.clear(input)
  await user.type(input, `${number}{Enter}`)
}

export function resetMushafReader() {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'fonts')
  window.history.replaceState(null, '', window.location.pathname)
}
