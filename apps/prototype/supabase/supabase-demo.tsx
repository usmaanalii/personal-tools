import { useState } from 'react'
import { Button } from '@scratch-pages/ui'
import { getChapters, type Chapter } from '../src/features/quran/quran-api'

type ApiState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; chapters: Chapter[] }
  | { status: 'error'; message: string }

const initialState: ApiState = { status: 'idle' }

function statusForState(state: ApiState): string {
  switch (state.status) {
    case 'idle':
      return 'Load the chapter catalogue to check the connection.'
    case 'loading':
      return 'Calling Supabase…'
    case 'success':
      return 'API request succeeded.'
    case 'error':
      return `API request failed: ${state.message}`
  }
}

export default function SupabaseDemo() {
  const [apiState, setApiState] = useState<ApiState>(initialState)

  async function handleCallApi() {
    setApiState({ status: 'loading' })
    try {
      const chapters = await getChapters(AbortSignal.timeout(10_000))
      setApiState({ status: 'success', chapters })
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'An unexpected error occurred.'
      setApiState({ status: 'error', message })
    }
  }

  return (
    <main className="[body:has(&)]:bg-ui-background mx-auto my-[12vh] max-w-[46rem] px-6 font-ui-body leading-[1.6] text-ui-foreground">
      <a
        className="mb-[18px] inline-block text-[.9rem] text-ui-primary"
        href={import.meta.env.BASE_URL}
      >
        ← All prototypes
      </a>
      <h1 className="leading-[1.15]">Quran chapters from Supabase</h1>
      <p>Load Quran chapters directly from the Supabase Edge Function.</p>
      <Button
        className="mt-4"
        onClick={handleCallApi}
        disabled={apiState.status === 'loading'}
      >
        Call the API
      </Button>
      <p className="text-ui-muted" role="status" aria-live="polite">
        {statusForState(apiState)}
      </p>
      {apiState.status === 'success' && (
        <section aria-label="Quran chapters">
          <ol>
            {apiState.chapters.map((chapter) => (
              <li key={chapter.id} value={chapter.id}>
                {chapter.name} · {chapter.meaning} · {chapter.verses} verses
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  )
}
