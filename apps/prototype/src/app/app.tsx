import { lazy, Suspense } from 'react'
import { PrototypeHome } from './prototype-home'
import { showQuranComMushafPreview } from './quran-com-mushaf-preview'
import { RouteLoading } from './route-loading'
import { ReaderLoading } from '../../quran/reader-loading'
import { ReaderAccount, type ReaderAuth } from './reader-account'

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

export default function App({ auth }: { readonly auth?: ReaderAuth }) {
  const route = getPrototypeRoute()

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

  return <PrototypeHome />
}
