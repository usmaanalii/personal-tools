import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { AccountControls } from '../../components/account-controls'
import { getSignInHref } from '../auth/account-location'
import {
  isDeletionEnabled,
  readDeletionProof,
} from '../auth/account-deletion/service'
import { getPageSession } from '../auth/session'

export const metadata: Metadata = { title: 'Profile — Personal Tools' }

export default async function ProfilePage() {
  const session = await getPageSession()
  if (session.status === 'guest') redirect(getSignInHref('/profile'))

  const deletionEnabled = isDeletionEnabled()
  const verifiedIntent = deletionEnabled
    ? readDeletionProof(await cookies(), session.identity.id)
    : undefined

  return (
    <main className="mx-auto max-w-md px-6 py-10">
      <h1 className="m-0 text-3xl font-bold">Profile</h1>

      <AccountControls
        key={session.identity.id}
        session={session}
        title="Account configuration"
        deletionEnabled={deletionEnabled}
        verifiedIntent={verifiedIntent}
      />
    </main>
  )
}
