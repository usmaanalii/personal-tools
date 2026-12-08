import { lazy, Suspense } from 'react'
import { PlaygroundHome } from './playground-home'
import { showQuranComMushafPreview } from './quran-com-mushaf-preview'
import { RouteLoading } from './route-loading'
import { ReaderLoading } from '../prototypes/quran/reader-loading'
import { ReaderAccount, type ReaderAuth } from './reader-account'

const QuranReader = lazy(() => import('../prototypes/quran/quran-reader'))
const MushafLab = lazy(() => import('../prototypes/mushaf/mushaf-lab'))
const MushafInteractionLab = lazy(
  () => import('../prototypes/mushaf-interaction/mushaf-interaction-lab'),
)
const QuranComMushafLab = lazy(
  () => import('../prototypes/quran-com-mushaf/quran-com-mushaf-lab'),
)
const WordAvailabilityPreview = lazy(
  () => import('../prototypes/quran/word-availability-preview'),
)
const QuranDataCoverage = lazy(
  () => import('../prototypes/quran/quran-data-coverage'),
)
const SupabaseDemo = lazy(() => import('../prototypes/supabase/supabase-demo'))
export function getPlaygroundRoute() {
  return window.location.pathname.split('/').filter(Boolean).at(-1)
}

export default function App({ auth }: { readonly auth?: ReaderAuth }) {
  const route = getPlaygroundRoute()
  if (route === 'mushaf') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Mushaf layout lab"
            message="Loading Mushaf lab…"
          />
        }
      >
        <MushafLab />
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
  if (showQuranComMushafPreview && route === 'quran-com-mushaf') {
    return (
      <Suspense
        fallback={
          <RouteLoading
            title="Quran.com Mushaf lab"
            message="Loading Quran.com Mushaf lab…"
          />
        }
      >
        <QuranComMushafLab />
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
  return <PlaygroundHome />
}
