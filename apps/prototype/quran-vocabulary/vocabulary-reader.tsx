import {
  Button,
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
} from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import {
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import {
  MushafPage,
  type MushafWordActivation,
  pageCount,
  validPage,
} from '../src/features/mushaf/mushaf-page'

const rootRoute = createRootRoute({
  validateSearch: (search: Record<string, unknown>) => {
    const value =
      search.page === undefined
        ? Number(localStorage.getItem('quran-vocabulary-page'))
        : search.page

    return { page: typeof value === 'number' && validPage(value) ? value : 1 }
  },
  component: Reader,
})

export default function VocabularyReader() {
  const [router] = useState(() =>
    createRouter({
      routeTree: rootRoute,
      basepath: `${import.meta.env.BASE_URL}quran-vocabulary`,
    }),
  )

  return <RouterProvider router={router} />
}

function Reader() {
  const [selected, setSelected] = useState<MushafWordActivation | null>(null)
  const [controlsOpen, setControlsOpen] = useState(true)
  const [meaning, setMeaning] = useState('Meaning unavailable')
  const [attempt, setAttempt] = useState(0)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const translations = useRef<Record<string, string> | null>(null)
  const { page } = rootRoute.useSearch()
  const navigate = rootRoute.useNavigate()

  useEffect(() => {
    localStorage.setItem('quran-vocabulary-page', String(page))
  }, [page])

  // A retry must repeat the request even when the selected word is unchanged.
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt triggers retry
  useEffect(() => {
    if (!selected) return

    if (translations.current) {
      setMeaning(
        translations.current[selected.ref]?.trim() || 'Meaning unavailable',
      )

      return
    }

    const controller = new AbortController()

    setMeaning('Loading meaning…')

    void fetch(`${import.meta.env.BASE_URL}qul/english-wbw-translation.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error('Translation unavailable')

        return response.json()
      })
      .then((data: unknown) => {
        const parsed = z.record(z.string(), z.string()).parse(data)

        translations.current = parsed
        setMeaning(parsed[selected.ref]?.trim() || 'Meaning unavailable')
      })
      .catch(() => {
        if (!controller.signal.aborted) setMeaning('Unable to load meaning')
      })

    return () => controller.abort()
  }, [selected, attempt])

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-2 bg-ui-surface px-4 py-2 text-ui-foreground">
        <div>
          <h1 className="m-0 text-base font-semibold">
            Quran vocabulary reader
          </h1>
          <span className="text-sm">
            Page {page} of {pageCount}
          </span>
        </div>
        {controlsOpen && (
          <nav aria-label="Page navigation" className="flex gap-2">
            <Button
              variant="outline"
              size="compact"
              disabled={page === 1}
              onClick={() => void navigate({ search: { page: page - 1 } })}
            >
              Previous page
            </Button>
            <Button
              variant="outline"
              size="compact"
              disabled={page === pageCount}
              onClick={() => void navigate({ search: { page: page + 1 } })}
            >
              Next page
            </Button>
          </nav>
        )}
        <Button
          variant="outline"
          size="compact"
          onClick={() => setControlsOpen((open) => !open)}
        >
          {controlsOpen ? 'Hide page controls' : 'Show page controls'}
        </Button>
      </header>
      <main className="flex justify-center bg-ui-background">
        <MushafPage
          number={page}
          onPageChange={(nextPage) =>
            void navigate({ search: { page: nextPage } })
          }
          onWordActivate={(word) => {
            trigger.current = word.trigger
            setSelected(word)
          }}
        />
      </main>
      <DialogRoot
        open={selected !== null}
        onOpenChange={(open) => !open && setSelected(null)}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            trigger.current?.focus()
          }}
        >
          <DialogTitle>Word details</DialogTitle>
          {selected && (
            <p>
              Surah {selected.ref.split(':')[0]}, ayah{' '}
              {selected.ref.split(':')[1]}
            </p>
          )}
          <p lang="ar" dir="rtl">
            {selected?.text}
          </p>
          <p>{meaning}</p>
          {meaning === 'Unable to load meaning' && (
            <Button onClick={() => setAttempt((value) => value + 1)}>
              Retry meaning
            </Button>
          )}
          <DialogClose asChild>
            <Button>Close word details</Button>
          </DialogClose>
        </DialogContent>
      </DialogRoot>
    </>
  )
}
