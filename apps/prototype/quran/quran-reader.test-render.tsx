import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import type { Session } from '@scratch-pages/auth'
import {
  guestSession,
  PrototypeLayout,
  PrototypePageMenu,
} from '../src/app/prototype-layout'
import QuranReader from './quran-reader'
import type { ReaderAuth } from '../src/app/reader-account'

export function ReaderExample({ auth }: { readonly auth?: ReaderAuth }) {
  const [session, setSession] = useState<Session>()
  useEffect(() => auth?.observeSession(setSession), [auth])

  return (
    <PrototypeLayout
      session={auth ? session : guestSession}
      getAccessToken={auth?.getAccountAccessToken}
    >
      <QuranReader toolbar={<PrototypePageMenu />} />
    </PrototypeLayout>
  )
}

export async function renderReader(auth?: ReaderAuth) {
  const user = userEvent.setup()
  render(<ReaderExample {...(auth && { auth })} />)
  await screen.findByRole('heading', { name: 'Al-Fātiḥah' })
  await screen.findByText('1:1')
  return { user }
}
