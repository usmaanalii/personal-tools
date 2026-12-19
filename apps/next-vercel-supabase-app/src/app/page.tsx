import { redirect } from 'next/navigation'
import { AccountDeletedNotice } from '../components/account-deleted-notice'
import { ConnectionLab } from '../components/connection-lab'
import { isDeletionEnabled } from './auth/account-deletion/service'
import { getSignInError } from './auth/account-location'
import { getPageSession } from './auth/session'

export default async function Home({ searchParams }: PageProps<'/'>) {
  const { auth, deletion } = await searchParams
  const callback = getSignInError(auth)
  if (callback) redirect(`/sign-in?auth=${callback}`)
  if (!isDeletionEnabled() || !deletion) return <ConnectionLab />

  const session = await getPageSession()

  return (
    <ConnectionLab
      notice={
        deletion === 'deleted' && session.status === 'guest' ? (
          <AccountDeletedNotice />
        ) : deletion === 'invalid' ? (
          <p id="account" role="alert" className="text-ui-error">
            This deletion link is invalid or expired. Request a new link from
            Profile.
          </p>
        ) : undefined
      }
    />
  )
}
