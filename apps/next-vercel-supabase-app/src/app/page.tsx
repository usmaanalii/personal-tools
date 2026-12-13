import { cookies } from 'next/headers'
import { AccountControls } from '../components/account-controls'
import { ConnectionLab } from '../components/connection-lab'
import {
  isDeletionEnabled,
  readDeletionProof,
} from './auth/account-deletion/service'
import { isAuthConfigured } from './auth/provider'
import { readSession } from './auth/session'

export default async function Home({ searchParams }: PageProps<'/'>) {
  const [jar, { auth, deletion }] = await Promise.all([cookies(), searchParams])
  const session = await readSession(jar)
  const deletionEnabled = isDeletionEnabled()
  const verifiedIntent =
    deletionEnabled && session.status === 'authenticated'
      ? readDeletionProof(jar, session.identity.id)
      : undefined
  const deletionReturn =
    deletionEnabled && (deletion === 'invalid' || deletion === 'deleted')
      ? deletion
      : undefined
  const callback =
    auth === 'denied' || auth === 'failed' || auth === 'link-expired'
      ? auth
      : undefined
  return (
    <ConnectionLab
      account={
        isAuthConfigured() && (
          <AccountControls
            session={session}
            callback={callback}
            deletionEnabled={deletionEnabled}
            deletionReturn={deletionReturn}
            verifiedIntent={verifiedIntent}
          />
        )
      }
    />
  )
}

// Disposable S3 Next-only verification fixture.
