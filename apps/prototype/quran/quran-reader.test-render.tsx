import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../src/app/app'
import type { ReaderAuth } from '../src/app/reader-account'

export async function renderReader(auth?: ReaderAuth) {
  const user = userEvent.setup()
  window.history.pushState({}, '', '/quran-translation-grammar/')
  render(<App {...(auth && { auth })} />)
  await screen.findByRole('heading', { name: 'Al-Fātiḥah' })
  await screen.findByText('1:1')
  return { user }
}
