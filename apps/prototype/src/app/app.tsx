import { vocabularyLibraryPath } from '../../quran-vocabulary/paths'
import { lazy, Suspense, useEffect, useState } from 'react'
import type { Session } from '@scratch-pages/auth'
import {
  getAccountReturn,
  getPrototypePathname,
  getSignInHref,
} from './account-location'
import {
  guestSession,
  PrototypeLayout,
  PrototypeToolbarSlot,
} from './prototype-layout'
import { PrototypeHome } from './prototype-home'
import { showQuranComMushafPreview } from './quran-com-mushaf-preview'
import { RouteLoading } from './route-loading'
import { ReaderLoading } from '../../quran/reader-loading'
import { ReaderAccount, type ReaderAuth } from './reader-account'
import { prototypeShellClassName } from './prototype-shell'

const VocabularyLibrary = lazy(
  () => import('../../quran-vocabulary/library/library'),
)
const Surahs = lazy(() => import('../../quran-vocabulary/surahs/surahs'))
const VocabularySearch = lazy(
  () => import('../../quran-vocabulary/search/search'),
)
const QuranReader = lazy(() => import('../../quran/quran-reader'))
const VocabularyReader = lazy(
  () => import('../../quran-vocabulary/vocabulary-reader'),
)
const MushafLab = lazy(() => import('../../mushaf/mushaf-lab'))
const MushafInteractionLab = lazy(
  () => import('../../mushaf-interaction/mushaf-interaction-lab'),
)
const WordAvailabilityPreview = lazy(
  () => import('../../quran-word-availability/word-availability-preview'),
)
const QuranDataCoverage = lazy(
  () => import('../../quran-data-coverage/quran-data-coverage'),
)
const SupabaseDemo = lazy(() => import('../../supabase/supabase-demo'))

export function getPrototypeRoute() {
  const pathname = getPrototypePathname(window.location.pathname)

  if (pathname === vocabularyLibraryPath) return 'vocabulary-library'
  if (pathname === `${import.meta.env.BASE_URL}quran-vocabulary/search/`)
    return 'vocabulary-search'

  return pathname.split('/').filter(Boolean).at(-1)
}

function getToolbarPlacement(route: string | undefined) {
  if (route === 'sign-in' || route === 'profile') return 'account'

  if (
    route === 'quran' ||
    route === 'quran-vocabulary' ||
    route === 'mushaf' ||
    (showQuranComMushafPreview && route === 'quran-com-mushaf')
  ) {
    return 'reader'
  }

  return 'header'
}

export default function App({
  auth,
  authLoading = false,
}: {
  readonly auth?: ReaderAuth
  readonly authLoading?: boolean
}) {
  const [observedSession, setSession] = useState<Session>()
  useEffect(() => auth?.observeSession(setSession), [auth])

  const session = auth || authLoading ? observedSession : guestSession
  const route = getPrototypeRoute()
  const guestProfile = route === 'profile' && session?.status === 'guest'
  const profileSignInHref = guestProfile
    ? getSignInHref(new URL(window.location.href))
    : undefined

  useEffect(() => {
    if (profileSignInHref) window.location.replace(profileSignInHref)
  }, [profileSignInHref])

  return (
    <PrototypeLayout
      session={session}
      toolbarPlacement={getToolbarPlacement(route)}
    >
      {profileSignInHref ? (
        <main className="mx-auto max-w-md px-6 py-10">
          <p role="status">Opening sign-in…</p>
          <a href={profileSignInHref}>Continue to sign in</a>
        </main>
      ) : (
        <PrototypeRoute route={route} auth={auth} session={session} />
      )}
    </PrototypeLayout>
  )
}

function PrototypeRoute({
  route,
  auth,
  session,
}: {
  readonly route: string | undefined
  readonly auth: ReaderAuth | undefined
  readonly session: Session | undefined
}) {
  if (route === 'privacy' || route === 'terms') return null

  if (route === 'sign-in' || route === 'profile') {
    const returnTo = getAccountReturn(window.location.search)
    const signedIn = session?.status === 'authenticated'
    const title =
      route === 'profile' ? 'Profile' : signedIn ? 'Account' : 'Sign in'

    return (
      <main
        className={`${prototypeShellClassName} mx-auto max-w-md px-6 py-10 font-ui-body text-ui-foreground`}
      >
        <h1 className="m-0 text-3xl font-bold">{title}</h1>
        {route === 'profile' && signedIn && (
          <p className="mt-2 mb-6 wrap-anywhere text-ui-muted">
            {session.identity.label}
          </p>
        )}
        {session?.status === 'guest' && (
          <p className="mb-6 text-ui-muted">
            Use Google or request a sign-in link by email. If sign-ups are
            enabled, either option can create an account.
          </p>
        )}
        {!session ? (
          <p role="status">
            {route === 'profile' ? 'Loading profile…' : 'Loading sign-in…'}
          </p>
        ) : auth ? (
          <ReaderAccount auth={auth} session={session} presentation={route} />
        ) : (
          <p role="status">Sign-in is currently unavailable.</p>
        )}
        <a
          className="inline-flex min-h-11 items-center text-ui-primary underline focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ui-focus"
          href={returnTo?.href ?? import.meta.env.BASE_URL}
        >
          {returnTo?.label ?? 'Back to prototypes'}
        </a>
      </main>
    )
  }

  if (route === 'vocabulary-library') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Learned vocabulary"
            message="Loading vocabulary library…"
          />
        }
      >
        <VocabularyLibrary getAccessToken={auth?.getVocabularyAccessToken} />
      </Suspense>
    )
  }

  if (route === 'vocabulary-search') {
    return (
      <Suspense
        fallback={
          <RouteLoading title="Search Quran" message="Loading search…" />
        }
      >
        <VocabularySearch />
      </Suspense>
    )
  }

  if (route === 'surahs') {
    return (
      <Suspense
        fallback={<RouteLoading title="Chapters" message="Loading chapters…" />}
      >
        <Surahs />
      </Suspense>
    )
  }

  if (route === 'quran-vocabulary') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Quran vocabulary reader"
            message="Loading reader…"
          />
        }
      >
        <VocabularyReader
          key={
            session?.status === 'authenticated' ? session.identity.id : 'guest'
          }
          getAccessToken={auth?.getVocabularyAccessToken}
        />
      </Suspense>
    )
  }

  const foundationAlias =
    showQuranComMushafPreview && route === 'quran-com-mushaf'

  if (route === 'mushaf' || foundationAlias) {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Mushaf layout lab"
            message="Loading Mushaf lab…"
          />
        }
      >
        <MushafLab defaultSource={foundationAlias ? 'quran-com' : 'tarteel'} />
      </Suspense>
    )
  }

  if (route === 'mushaf-interaction') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Mushaf interaction lab"
            message="Loading Mushaf interaction lab…"
          />
        }
      >
        <MushafInteractionLab />
      </Suspense>
    )
  }

  if (route === 'quran') {
    const toolbar = (
      <header>
        <PrototypeToolbarSlot />
      </header>
    )

    return (
      <Suspense
        fallback={
          <ReaderLoading message="Loading Quran reader…" toolbar={toolbar} />
        }
      >
        <QuranReader toolbar={toolbar} />
        {(auth?.callback || auth?.deletionCallback) && (
          <ReaderAccount auth={auth} session={session} />
        )}
      </Suspense>
    )
  }

  if (route === 'quran-word-availability') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Quran word availability"
            message="Loading word availability…"
          />
        }
      >
        <WordAvailabilityPreview />
      </Suspense>
    )
  }

  if (route === 'quran-data-coverage') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Qur’an data coverage"
            message="Loading coverage…"
          />
        }
      >
        <QuranDataCoverage />
      </Suspense>
    )
  }

  if (route === 'supabase') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Supabase API demo"
            message="Loading Supabase demo…"
          />
        }
      >
        <SupabaseDemo />
      </Suspense>
    )
  }

  return <PrototypeHome />
}
