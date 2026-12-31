import {
  vocabularyLibraryPath,
  vocabularyReaderPath,
  vocabularySearchPath,
} from '../../quran-vocabulary-tracker/paths'
import { VocabularySignIn } from '../../quran-vocabulary-tracker/vocabulary-sign-in'
import { validPage } from '../features/mushaf/mushaf-pages'
import { wordReferenceSchema } from '../features/mushaf/mushaf-source'
import { lazy, Suspense, useEffect, useState } from 'react'
import { AccountToolbar } from '@scratch-pages/ui'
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
  PrototypeTitleRow,
} from './prototype-layout'
import { PrototypeHome } from './prototype-home'
import {
  AccountReading,
  ReadingAccountContext,
  ReadingSettings,
} from './reading-settings'
import { RouteLoading } from './route-loading'
import { ReaderLayout } from '../../quran/reader-layout'
import { WordSourcesHeader } from '../../quran/word-sources-header'
import { ReaderAccount, type ReaderAuth } from './reader-account'
import { prototypeShellClassName } from './prototype-shell'

const VocabularySignInContext = lazy(
  () => import('../../quran-vocabulary-tracker/vocabulary-sign-in-context'),
)
const VocabularyLibrary = lazy(
  () => import('../../quran-vocabulary-tracker/library/library'),
)
const Surahs = lazy(
  () => import('../../quran-vocabulary-tracker/surahs/surahs'),
)
const VocabularySearch = lazy(
  () => import('../../quran-vocabulary-tracker/search/search'),
)
const WordSources = lazy(() => import('../../quran/word-sources'))
const VocabularyReader = lazy(
  () => import('../../quran-vocabulary-tracker/vocabulary-reader'),
)
const RecitationLibrary = lazy(
  () => import('../../recitation-library/listening'),
)
const RecitationBook = lazy(() =>
  import('../../hifz-revision-planner/recitation-book').then(
    ({ RecitationBook }) => ({
      default: RecitationBook,
    }),
  ),
)
const QuranQuestionsRecallPage = lazy(
  () => import('../../quran-questions-recall/quran-questions-recall-page'),
)
const MushafReader = lazy(() => import('../../mushaf-reader/mushaf-reader'))
const DigitalKhatt = lazy(() => import('../../digitalkhatt/reader'))
const QuranComContentExplorer = lazy(
  () => import('../../quran-com-content-explorer/explorer'),
)
const QulResourceBrowser = lazy(
  () => import('../../qul-resource-browser/explorer'),
)
const RecitationTrial = lazy(() =>
  import('../../recitation-trial/trial').then(({ Trial }) => ({
    default: Trial,
  })),
)
const TilawaLab = lazy(() => import('../../tilawa-lab/lab'))
const Companion = lazy(() => import('../../hifdh-companion/companion'))
const QuranWordRootCoverage = lazy(
  () => import('../../quran-word-root-coverage/quran-word-root-coverage'),
)

export function getPrototypeRoute() {
  const pathname = getPrototypePathname(window.location.pathname)

  if (pathname === vocabularyLibraryPath) return 'vocabulary-library'
  if (pathname === vocabularySearchPath) return 'vocabulary-search'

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
      getAccessToken={auth?.getAccountAccessToken}
    >
      {profileSignInHref ? (
        <main className="mx-auto max-w-md px-6 py-10">
          <p role="status">Opening sign-in…</p>

          <a href={profileSignInHref}>Continue to sign in</a>
        </main>
      ) : (
        <ReadingRoute route={route} auth={auth} session={session} />
      )}
    </PrototypeLayout>
  )
}

function ReadingRoute(props: Parameters<typeof PrototypeRoute>[0]) {
  const { auth, session, route } = props
  const content = <PrototypeRoute {...props} />

  if (
    !route ||
    ![
      'mushaf-reader',
      'digitalkhatt',
      'quran-com-content-explorer',
      'qul-resource-browser',
      'quran-questions-recall',
      'hifz-revision-planner',
      'hifdh-companion',
      'quran-vocabulary-tracker',
      'vocabulary-library',
      'vocabulary-search',
      'surahs',
    ].includes(route)
  )
    return content

  if (!session)
    return (
      <main>
        <p role="status">Loading account…</p>
      </main>
    )
  if (session.status === 'guest' || !auth?.reading) return content

  return (
    <AccountReading
      key={session.identity.id}
      accountId={session.identity.id}
      reading={auth.reading}
    >
      {content}
    </AccountReading>
  )
}

function AccountPage({
  route,
  auth,
  session,
}: {
  readonly route: 'sign-in' | 'profile'
  readonly auth: ReaderAuth | undefined
  readonly session: Session | undefined
}) {
  const returnTo = getAccountReturn(window.location.search)
  const vocabularySignIn =
    route === 'sign-in' ? getVocabularySignIn(returnTo) : undefined
  const vocabularyWord =
    vocabularySignIn?.kind === 'word' ? vocabularySignIn : undefined
  const reauthenticate =
    route === 'sign-in' &&
    new URLSearchParams(window.location.search).get('reason') === 'expired'
  const accountSession = reauthenticate ? guestSession : session
  const signedIn = accountSession?.status === 'authenticated'
  const signInTitle = vocabularySignIn ? 'Sign in to track words' : 'Sign in'
  const defaultTitle = signedIn ? 'Account' : signInTitle
  const accountTitle = route === 'profile' ? 'Profile' : defaultTitle
  const title = reauthenticate ? 'Sign in again' : accountTitle
  const returnHref = returnTo?.href ?? import.meta.env.BASE_URL
  const returnLabel = vocabularyWord
    ? 'Back to the word'
    : (returnTo?.label ?? 'Back to prototypes')

  if (vocabularySignIn) {
    return (
      <VocabularySignIn
        key={accountSession?.status ?? 'guest'}
        title={title}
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

  return (
    <main
      className={`${prototypeShellClassName} mx-auto max-w-md px-6 py-10 font-ui-body text-ui-foreground`}
    >
      <PrototypeTitleRow
        links={<AccountToolbar homeHref={import.meta.env.BASE_URL} />}
      >
        <h1 className="m-0 text-3xl font-bold">{title}</h1>
      </PrototypeTitleRow>

      {route === 'profile' && signedIn && (
        <p className="mt-2 mb-6 wrap-anywhere text-ui-muted">
          {accountSession.identity.label}
        </p>
      )}

      {route === 'profile' && signedIn && auth?.reading && (
        <ReadingSettings
          key={accountSession.identity.id}
          accountId={accountSession.identity.id}
          reading={auth.reading}
        />
      )}

      {session?.status === 'guest' && (
        <p className="mb-6 text-ui-muted">
          Use Google or request a sign-in link by email. If sign-ups are
          enabled, either option can create an account.
        </p>
      )}

      {!accountSession && (
        <p role="status">
          {route === 'profile' ? 'Loading profile…' : 'Loading sign-in…'}
        </p>
      )}

      {accountSession && auth && (
        <ReaderAccount
          auth={auth}
          session={accountSession}
          presentation={route}
        />
      )}

      {accountSession && !auth && (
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

function PrototypeRoute({
  route,
  auth,
  session,
}: {
  readonly route: string | undefined
  readonly auth: ReaderAuth | undefined
  readonly session: Session | undefined
}) {
  if (route === 'privacy' || route === 'terms') return <PrototypePageMenu />

  if (route === 'sign-in' || route === 'profile')
    return <AccountPage route={route} auth={auth} session={session} />

  const accountId =
    session?.status === 'authenticated' ? session.identity.id : undefined

  if (route === 'recitation-library') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Recitation Library"
            message="Loading Recitation Library…"
          />
        }
      >
        <RecitationLibrary />
      </Suspense>
    )
  }

  if (route === 'hifz-revision-planner') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Hifz Revision Planner"
            message="Loading Hifz Revision Planner…"
          />
        }
      >
        <RecitationBook
          accountId={accountId}
          getToken={auth?.getAccountAccessToken}
        />
      </Suspense>
    )
  }

  if (route === 'quran-questions-recall') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Quran Questions & Recall"
            message="Loading Quran Questions & Recall…"
          />
        }
      >
        <QuranQuestionsRecallPage
          getAccessToken={auth?.getAccountAccessToken}
        />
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
        <VocabularyLibrary getAccessToken={auth?.getAccountAccessToken} />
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

  if (route === 'quran-vocabulary-tracker') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Quran Vocabulary Tracker"
            message="Loading reader…"
          />
        }
      >
        <VocabularyReader
          key={accountId ?? 'guest'}
          getAccessToken={auth?.getAccountAccessToken}
        />
      </Suspense>
    )
  }

  if (route === 'qul-resource-browser') {
    return (
      <Suspense
        fallback={
          <RouteLoading title="QUL Explorer" message="Loading QUL Explorer…" />
        }
      >
        <QulResourceBrowser />
      </Suspense>
    )
  }

  if (route === 'quran-com-content-explorer') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Quran.com Explorer"
            message="Opening the Mushaf…"
          />
        }
      >
        <QuranComContentExplorer />
      </Suspense>
    )
  }

  if (route === 'digitalkhatt') {
    return (
      <Suspense
        fallback={<RouteLoading title="DigitalKhatt" message="Opening page…" />}
      >
        <DigitalKhatt />
      </Suspense>
    )
  }

  if (route === 'mushaf-reader') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Mushaf Reader"
            message="Loading Mushaf Reader…"
          />
        }
      >
        <MushafReader />
      </Suspense>
    )
  }

  if (route === 'quran-translation-grammar') {
    return (
      <Suspense
        fallback={
          <ReaderLayout showSources={false}>
            <WordSourcesHeader />

            <p role="status">Loading Quran Word Sources…</p>
          </ReaderLayout>
        }
      >
        <ReadingAccountContext
          value={
            accountId && auth?.reading
              ? { accountId, reading: auth.reading }
              : undefined
          }
        >
          <WordSources />
        </ReadingAccountContext>

        {(auth?.callback || auth?.deletionCallback) && (
          <ReaderAccount auth={auth} session={session} />
        )}
      </Suspense>
    )
  }

  if (route === 'hifdh-companion') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Hifdh Companion"
            message="Loading Hifdh Companion…"
          />
        }
      >
        <Companion />
      </Suspense>
    )
  }

  if (route === 'recitation-trial')
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Recitation Trial"
            message="Loading Recitation Trial…"
          />
        }
      >
        <RecitationTrial />
      </Suspense>
    )

  if (route === 'tilawa-lab') {
    return (
      <Suspense
        fallback={
          <RouteLoading title="Tilawa Lab" message="Loading Tilawa Lab…" />
        }
      >
        <TilawaLab />
      </Suspense>
    )
  }

  if (route === 'quran-word-root-coverage') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Quran Word & Root Coverage"
            message="Loading coverage…"
          />
        }
      >
        <QuranWordRootCoverage />
      </Suspense>
    )
  }

  return <PrototypeHome />
}
