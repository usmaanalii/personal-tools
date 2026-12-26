import { redirect } from 'next/navigation'
import { AccountDeletedNotice } from '../components/account-deleted-notice'
import { ConnectionLab } from '../components/connection-lab'
import { isDeletionEnabled } from './auth/account-deletion/service'
import { getSignInError } from './auth/account-location'
import { getPageSession } from './auth/session'

function getDeletionMessage(deletion: string | string[]) {
  if (deletion === 'invalid')
    return 'This deletion link is invalid or expired. Request a new link from Profile.'
  if (deletion === 'rate-limited')
    return 'Too many verification attempts. Wait before requesting a new link from Profile.'
  if (deletion === 'unavailable')
    return 'We couldn’t verify this deletion link. Request a new link from Profile later.'

  return undefined
}

export default async function Home({ searchParams }: PageProps<'/'>) {
  const { auth, deletion } = await searchParams
  const callback = getSignInError(auth)
  if (callback) redirect(`/sign-in?auth=${callback}`)
  if (!isDeletionEnabled() || !deletion) return <ConnectionLab />

  if (deletion === 'deleted' && (await getPageSession()).status === 'guest')
    return <ConnectionLab notice={<AccountDeletedNotice />} />

  const message = getDeletionMessage(deletion)

  return (
    <ConnectionLab
      notice={
        message && (
          <p id="account" role="alert" className="text-ui-error">
            {message}
          </p>
        )
      }
    />
  )
}
