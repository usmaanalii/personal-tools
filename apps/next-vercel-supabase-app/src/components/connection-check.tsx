'use client'

import { useEffect, useState } from 'react'
import { Button } from '@scratch-pages/ui'
import {
  ChaptersResponseSchema,
  type Chapter,
} from '@scratch-pages/api-contracts/quran-reading'

const catalogueStorageKey = 'next-connection-chapter-catalogue'

type ConnectionState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; chapters: Chapter[] }
  | { status: 'error'; message: string }

function getSavedChapters() {
  try {
    const saved = sessionStorage.getItem(catalogueStorageKey)
    if (saved === null) return undefined

    const payload: unknown = JSON.parse(saved)
    const catalogue = ChaptersResponseSchema.safeParse(payload)

    return catalogue.data?.chapters
  } catch {
    return undefined
  }
}

function saveChapters(chapters: Chapter[]) {
  try {
    sessionStorage.setItem(catalogueStorageKey, JSON.stringify({ chapters }))
  } catch {
    // Storage can be blocked while the live catalogue remains available.
  }
}

function getConnectionCopy(state: ConnectionState) {
  switch (state.status) {
    case 'idle':
      return { button: 'Check connection', status: 'Ready when you are.' }
    case 'loading':
      return { button: 'Checking connection…', status: 'Waiting for Supabase…' }
    case 'success':
      return { button: 'Check again', status: 'Quran chapters loaded.' }
    case 'error':
      return { button: 'Try again', status: '' }
  }
}

export function ConnectionCheck() {
  const [state, setState] = useState<ConnectionState>({ status: 'idle' })
  const copy = getConnectionCopy(state)

  useEffect(() => {
    const chapters = getSavedChapters()
    if (chapters) setState({ status: 'success', chapters })
  }, [])

  async function checkConnection() {
    setState({ status: 'loading' })
    try {
      const response = await fetch('/api/supabase', { cache: 'no-store' })
      if (response.status === 503) {
        setState({ status: 'error', message: 'Supabase is not configured.' })
        return
      }
      if (!response.ok) throw new Error('Connection check failed')
      const payload: unknown = await response.json()
      const { chapters } = ChaptersResponseSchema.parse(payload)
      saveChapters(chapters)
      setState({ status: 'success', chapters })
    } catch {
      setState({
        status: 'error',
        message: 'Could not load Quran chapters. Please try again.',
      })
    }
  }

  return (
    <section
      className="rounded-ui-card border border-solid border-ui-border bg-ui-surface p-[clamp(1.5rem,5vw,3rem)] shadow-ui-card"
      aria-labelledby="connection-heading"
    >
      <h2
        id="connection-heading"
        className="mt-3 mb-4 text-[clamp(1.5rem,4vw,2rem)] leading-[1.25]"
      >
        Quran chapters
      </h2>

      <p className="max-w-[40rem] text-ui-muted">
        The request travels through this app’s Next.js server to a public
        Supabase function.
      </p>

      <Button
        className="mt-4"
        size={state.status === 'success' ? 'icon' : 'compact'}
        variant={state.status === 'success' ? 'ghost' : 'primary'}
        icon={
          state.status === 'success' || state.status === 'error'
            ? 'retry'
            : undefined
        }
        aria-label={copy.button}
        title={state.status === 'success' ? copy.button : undefined}
        type="button"
        disabled={state.status === 'loading'}
        onClick={() => {
          void checkConnection()
        }}
      >
        {state.status !== 'success' && copy.button}
      </Button>

      {state.status === 'error' && (
        <p className="max-w-[40rem] text-ui-error" role="alert">
          {state.message}
        </p>
      )}

      <p
        className="mb-0 min-h-[1.6em] max-w-[40rem] text-ui-foreground wrap-anywhere"
        role="status"
      >
        {copy.status}
      </p>

      {state.status === 'success' && (
        <section
          aria-label="Chapter catalogue"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to focus this scrollable list.
          tabIndex={0}
          className="max-h-56 overflow-auto focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ui-focus"
        >
          <ol>
            {state.chapters.map((chapter) => (
              <li key={chapter.id} value={chapter.id}>
                {chapter.name} · {chapter.meaning} · {chapter.verses} verses
              </li>
            ))}
          </ol>
        </section>
      )}
    </section>
  )
}
