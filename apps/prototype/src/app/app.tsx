import { lazy, Suspense } from 'react'
import { AccountToolbar, SignInLink } from '@scratch-pages/ui'
import { getReaderReturn } from './account-location'
import { PrototypeHome } from './prototype-home'
import { showQuranComMushafPreview } from './quran-com-mushaf-preview'
import { RouteLoading } from './route-loading'
import { ReaderLoading } from '../../quran/reader-loading'
import { ReaderAccount, type ReaderAuth } from './reader-account'
import { prototypeShellClassName } from './prototype-shell'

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
  return window.location.pathname.split('/').filter(Boolean).at(-1)
}

export default function App({
  auth,
  authLoading = false,
}: {
  readonly auth?: ReaderAuth
  readonly authLoading?: boolean
}) {
  const route = getPrototypeRoute()

  if (route === 'sign-in') {
    const returnTo = getReaderReturn(window.location.search)

    return (
      <>
        <header>
          <AccountToolbar homeHref={import.meta.env.BASE_URL} />
        </header>
        <main
          className={`${prototypeShellClassName} mx-auto max-w-md px-6 py-10 font-ui-body text-ui-foreground`}
        >
          <h1 className="m-0 text-3xl font-bold">Sign in</h1>
          <p className="mb-6 text-ui-muted">
            Use Google or request a sign-in link by email. If sign-ups are
            enabled, either option can create an account.
          </p>
          {auth ? (
            <ReaderAccount auth={auth} />
          ) : (
            <p role="status">
              {authLoading
                ? 'Loading sign-in…'
                : 'Sign-in is currently unavailable.'}
            </p>
          )}
          <a
            className="inline-flex min-h-11 items-center text-ui-primary underline focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ui-focus"
            href={returnTo ?? import.meta.env.BASE_URL}
          >
            {returnTo ? 'Return to reader' : 'Back to prototypes'}
          </a>
        </main>
      </>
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
        <VocabularyReader />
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
    return (
      <Suspense fallback={<ReaderLoading message="Loading Quran reader…" />}>
        <QuranReader />
        {auth && <ReaderAccount auth={auth} />}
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

  return (
    <>
      <header>
        <AccountToolbar homeHref={import.meta.env.BASE_URL}>
          <SignInLink href={`${import.meta.env.BASE_URL}sign-in/`} />
        </AccountToolbar>
      </header>
      <PrototypeHome />
    </>
  )
}
