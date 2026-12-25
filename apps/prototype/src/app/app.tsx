import {
  vocabularyLibraryPath,
  vocabularyReaderPath,
} from '../../quran-vocabulary/paths'
import { VocabularySignIn } from '../../quran-vocabulary/vocabulary-sign-in'
import { validPage } from '../features/mushaf/mushaf-pages'
import { wordReferenceSchema } from '../features/mushaf/mushaf-source'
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
  PrototypePageMenu,
  PrototypeToolbarSlot,
} from './prototype-layout'
import { PrototypeHome } from './prototype-home'
import { showQuranComMushafPreview } from './quran-com-mushaf-preview'
import { RouteLoading } from './route-loading'
import { ReaderLoading } from '../../quran/reader-loading'
import { ReaderAccount, type ReaderAuth } from './reader-account'
import { prototypeShellClassName } from './prototype-shell'

const VocabularySignInContext = lazy(
  () => import('../../quran-vocabulary/vocabulary-sign-in-context'),
)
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
const RecitationBook = lazy(() =>
  import('../../quran-hifz/recitation-book').then(({ RecitationBook }) => ({
    default: RecitationBook,
  })),
)
const StudyLibraryPage = lazy(
  () => import('../../study-library/study-library-page'),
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

function getVocabularySignIn(returnTo: ReturnType<typeof getAccountReturn>) {
  if (!returnTo) return undefined

  const destination = new URL(returnTo.href, window.location.origin)
  if (destination.pathname === vocabularyLibraryPath)
    return { kind: 'library' } as const
  if (
    destination.pathname !== vocabularyReaderPath ||
    destination.searchParams.get('view') !== 'word'
  )
    return undefined

  const word = wordReferenceSchema.safeParse(
    destination.searchParams.get('word'),
  )
  const page = Number(destination.searchParams.get('page'))

  return word.success && validPage(page)
    ? ({ kind: 'word', word: word.data, page } as const)
    : undefined
}

function getToolbarPlacement(
  route: string | undefined,
  vocabularySignIn: boolean,
) {
  if (vocabularySignIn || route === 'vocabulary-library') return 'reader'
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
  const returnTo =
    route === 'sign-in' || route === 'profile'
      ? getAccountReturn(window.location.search)
      : undefined
  const vocabularySignIn =
    route === 'sign-in' ? getVocabularySignIn(returnTo) : undefined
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
      toolbarPlacement={getToolbarPlacement(route, Boolean(vocabularySignIn))}
    >
      {profileSignInHref ? (
        <main className="mx-auto max-w-md px-6 py-10">
          <p role="status">Opening sign-in…</p>
          <a href={profileSignInHref}>Continue to sign in</a>
        </main>
      ) : (
        <PrototypeRoute
          route={route}
          auth={auth}
          session={session}
          returnTo={returnTo}
          vocabularySignIn={vocabularySignIn}
        />
      )}
    </PrototypeLayout>
  )
}

function PrototypeRoute({
  route,
  auth,
  session,
  returnTo,
  vocabularySignIn,
}: {
  readonly route: string | undefined
  readonly auth: ReaderAuth | undefined
  readonly session: Session | undefined
  readonly returnTo: ReturnType<typeof getAccountReturn>
  readonly vocabularySignIn: ReturnType<typeof getVocabularySignIn>
}) {
  if (route === 'privacy' || route === 'terms') return null

  if (route === 'sign-in' || route === 'profile') {
    const vocabularyWord =
      vocabularySignIn?.kind === 'word' ? vocabularySignIn : undefined
    const reauthenticate =
      route === 'sign-in' &&
      new URLSearchParams(window.location.search).get('reason') === 'expired'
    const accountSession = reauthenticate ? guestSession : session
    const signedIn = accountSession?.status === 'authenticated'
    const returnHref = returnTo?.href ?? import.meta.env.BASE_URL
    const returnLabel = vocabularyWord
      ? 'Back to the word'
      : (returnTo?.label ?? 'Back to prototypes')

    if (vocabularySignIn) {
      return (
        <VocabularySignIn
          title={
            reauthenticate
              ? 'Sign in again'
              : signedIn
                ? 'Account'
                : 'Sign in to track words'
          }
          auth={auth}
          session={accountSession}
          returnHref={returnHref}
          returnLabel={returnLabel}
          context={
            vocabularyWord && (
              <Suspense
                fallback={<p role="status">Loading the selected word…</p>}
              >
                <VocabularySignInContext
                  page={vocabularyWord.page}
                  word={vocabularyWord.word}
                />
              </Suspense>
            )
          }
        />
      )
    }

    const title = reauthenticate
      ? 'Sign in again'
      : route === 'profile'
        ? 'Profile'
        : signedIn
          ? 'Account'
          : 'Sign in'

    return (
      <main
        className={`${prototypeShellClassName} mx-auto max-w-md px-6 py-10 font-ui-body text-ui-foreground`}
      >
        <h1 className="m-0 text-3xl font-bold">{title}</h1>
        {route === 'profile' && signedIn && (
          <p className="mt-2 mb-6 wrap-anywhere text-ui-muted">
            {accountSession.identity.label}
          </p>
        )}
        {session?.status === 'guest' && (
          <p className="mb-6 text-ui-muted">
            Use Google or request a sign-in link by email. If sign-ups are
            enabled, either option can create an account.
          </p>
        )}
        {!accountSession ? (
          <p role="status">
            {route === 'profile' ? 'Loading profile…' : 'Loading sign-in…'}
          </p>
        ) : auth ? (
          <ReaderAccount
            auth={auth}
            session={accountSession}
            presentation={route}
          />
        ) : (
          <p role="status">Sign-in is currently unavailable.</p>
        )}
        <a
          className="inline-flex min-h-11 items-center text-ui-primary underline focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ui-focus"
          href={returnHref}
        >
          {returnLabel}
        </a>
      </main>
    )
  }

  if (route === 'quran-hifz') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Recitation Book"
            message="Loading Recitation Book…"
          />
        }
      >
        <RecitationBook
          accountId={
            session?.status === 'authenticated'
              ? session.identity.id
              : undefined
          }
          getToken={auth?.getVocabularyAccessToken}
        />
      </Suspense>
    )
  }

  if (route === 'study-library') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Study Library"
            message="Loading Study Library…"
          />
        }
      >
        <StudyLibraryPage getAccessToken={auth?.getVocabularyAccessToken} />
      </Suspense>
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
      <PrototypePageMenu>
        <PrototypeToolbarSlot />
      </PrototypePageMenu>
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
