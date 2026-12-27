import {
  Button,
  IconButton,
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@scratch-pages/ui'
import { useCallback, useEffect, useRef, useState } from 'react'
import { surahNames } from '../src/features/mushaf/surah-names'
import { PrototypeTitleRow } from '../src/app/prototype-layout'
import { PrototypeLogo } from '../src/app/prototype-logo'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { useReadingEdition } from '../src/app/reading-settings'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import {
  MushafPage,
  type MushafWordActivation,
  validPage,
} from '../src/features/mushaf/mushaf-page'
import { editionLabels } from '../src/features/mushaf/mushaf-source'
import { Catalogue } from './catalogue'
import { Translation } from './translation'
import { Sources } from './sources'

const tools = [
  ['Translation', 'list-ayah-translations'],
  ['Tafsir', 'list-ayah-tafsirs'],
  ['Recitation', 'list-ayah-recitation'],
  ['Word data', 'verses-by_verse_key'],
  ['Related aayaat', 'list-related-verses-by-key'],
  ['Hadith', 'hadiths-by-ayah'],
  ['Answers', 'list-ayah-answers'],
] as const

function getPage(last: number) {
  const requested = Number(
    new URLSearchParams(location.search).get('page') ?? 1,
  )

  return validPage(requested) && requested <= last ? requested : null
}

export default function MushafExplorer() {
  const edition = useReadingEdition()
  const [source] = useState(() => createEditionSource(edition))
  const [word, setWord] = useState<MushafWordActivation | null>(null)
  const [requested, setPage] = useState(() => getPage(source.pageCount))
  const page = requested ?? 1
  const [input, setInput] = useState(String(page))
  const [tab, setTab] = useState('Explore')
  const [reading, setReading] = useState(false)
  const [operation, setOperation] = useState('')
  const dismiss = useRef<HTMLButtonElement>(null)
  const apiTab = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  const aayah = word?.ref.split(':').slice(0, 2).join(':')

  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
    if (word?.keyboard && document.activeElement === word.trigger)
      dismiss.current?.focus()
  }, [word])

  function openTab(name: string, id = '') {
    if (panel.current) panel.current.scrollTop = 0

    setOperation(id)
    setTab(name)
  }

  const showPage = useCallback((number: number | null) => {
    setPage(number)
    setReading(false)
    setInput(String(number ?? 1))
    setWord(null)
  }, [])

  useEffect(() => {
    const restore = () => showPage(getPage(source.pageCount))
    window.addEventListener('popstate', restore)

    return () => window.removeEventListener('popstate', restore)
  }, [source, showPage])

  function navigate(number: number | undefined) {
    if (number === undefined || number === requested) return

    const url = new URL(location.href)
    url.searchParams.set('page', String(number))
    history.pushState(null, '', url)
    showPage(number)
  }

  function close() {
    word?.trigger.focus()
    setReading(false)
    setWord(null)
    openTab('Explore')
  }

  return (
    <main
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) close()
      }}
      className={`${prototypeShellClassName} mx-auto min-h-dvh max-w-7xl font-ui-body text-ui-foreground`}
    >
      <header className="px-2 py-2 sm:px-4 max-sm:[&_button[aria-haspopup=dialog]_span]:hidden">
        <PrototypeTitleRow>
          <h1 className="m-0 flex min-w-0 items-center gap-1.5 text-sm font-semibold min-[23rem]:text-base sm:gap-2 sm:text-lg">
            <PrototypeLogo
              name="explorer"
              className="size-6 shrink-0 min-[23rem]:size-7 sm:size-9"
            />
            Mushaf Explorer
          </h1>

          <Button
            size="compact"
            variant="outline"
            className="shrink-0"
            onClick={() => openTab(tab === 'API' ? 'Explore' : 'API')}
          >
            {tab === 'API' ? 'Back to page' : 'Browse all APIs'}
          </Button>
        </PrototypeTitleRow>
      </header>

      {requested === null && (
        <p role="status" className="text-center">
          Invalid page. Showing page 1 of {source.pageCount}.
        </p>
      )}

      <div className="grid lg:grid-cols-[1fr_26rem]">
        <div className="min-w-0">
          <nav
            aria-label="Page navigation"
            className="flex items-center justify-center gap-1 pb-2"
          >
            <IconButton
              icon="previous"
              label="Previous page"
              disabled={page === 1}
              onClick={() => navigate(page - 1)}
            />

            <form
              className="flex items-center gap-2 text-sm"
              onSubmit={(event) => {
                event.preventDefault()
                navigate(Number(input))
              }}
            >
              <input
                aria-label="Page number"
                type="number"
                min={1}
                max={source.pageCount}
                required
                value={input}
                onChange={(event) => setInput(event.target.value)}
                className="min-h-11 w-16 rounded-ui-control border border-solid border-ui-border bg-ui-surface px-2 text-base text-ui-foreground focus-visible:outline-ui-focus"
              />
              of {source.pageCount}
              <Button type="submit">Go</Button>
            </form>

            <IconButton
              icon="next"
              label="Next page"
              disabled={page === source.pageCount}
              onClick={() => navigate(page + 1)}
            />
          </nav>

          <div className="mx-auto flex max-w-[min(44rem,calc((100dvh-8rem)*100/183))] justify-center [--mushaf-available-height:calc(100dvh-8rem)] portrait:max-w-full max-lg:landscape:max-w-full">
            <MushafPage
              number={page}
              source={source}
              onPageSwipe={navigate}
              highlightedWords={word ? [word.ref] : undefined}
              onWordActivate={(next) =>
                word?.ref === next.ref ? close() : setWord(next)
              }
            />
          </div>
        </div>

        <aside
          ref={panel}
          data-open={Boolean(word) || tab !== 'Explore'}
          className="min-w-0 overflow-y-auto border-0 border-solid border-ui-border bg-ui-surface p-4 max-lg:data-[open=true]:fixed max-lg:data-[open=true]:inset-x-0 max-lg:data-[open=true]:bottom-0 max-lg:data-[open=true]:z-20 max-lg:data-[open=true]:max-h-[60dvh] max-lg:rounded-t-ui-card max-lg:border-t lg:sticky lg:top-0 lg:max-h-[calc(100dvh-4rem)] lg:border-l lg:p-6"
        >
          {word ? (
            <div className="flex items-center justify-between">
              <div>
                <span lang="ar" dir="rtl" className="block text-xl">
                  {surahNames[Number(word.ref.split(':')[0]) - 1]}
                </span>

                <span className="text-sm text-ui-muted">{word.ref}</span>
              </div>

              <span lang="ar" dir="rtl" className="text-3xl">
                {word.text}
              </span>

              <IconButton
                ref={dismiss}
                label="Close details"
                icon="close"
                onClick={close}
              />
            </div>
          ) : (
            <h2 className="my-1 text-xl">Page {page}</h2>
          )}

          <p className="my-2 text-sm text-ui-muted">{editionLabels[edition]}</p>

          <TabsRoot value={tab} onValueChange={openTab}>
            <TabsList
              aria-label="Explorer tools"
              className="flex border-0 border-b border-solid border-ui-border"
            >
              <TabsTrigger value="Explore">Explore</TabsTrigger>

              <TabsTrigger value="Sources">Sources</TabsTrigger>

              <TabsTrigger value="API" ref={apiTab}>
                API
              </TabsTrigger>
            </TabsList>

            {reading && aayah && (
              <Translation ayah={aayah} inspect={tab === 'API'} />
            )}

            <TabsContent value="Explore">
              {aayah && !reading && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm">Saheeh International</span>

                  <Button onClick={() => setReading(true)}>
                    Read translation
                  </Button>
                </div>
              )}

              <p className="text-sm leading-relaxed text-ui-muted">
                {word
                  ? `Explore APIs for aayah ${aayah}.`
                  : 'Select a word on the page to explore its aayah.'}
              </p>

              {tools.map(([label, id]) => (
                <button
                  key={id}
                  type="button"
                  className="flex min-h-12 w-full cursor-pointer items-center justify-between border-0 border-b border-solid border-ui-border bg-transparent text-left font-ui-body text-base text-ui-foreground hover:text-ui-primary focus-visible:outline-ui-focus"
                  onClick={() => {
                    apiTab.current?.focus()
                    openTab('API', id)
                  }}
                >
                  {label}

                  <span aria-hidden="true" className="text-xs text-ui-muted">
                    API
                  </span>
                </button>
              ))}
            </TabsContent>

            <TabsContent value="Sources">
              <Sources />
            </TabsContent>

            <TabsContent value="API">
              <Catalogue initialQuery={operation} aayah={aayah} />
            </TabsContent>
          </TabsRoot>
        </aside>
      </div>
    </main>
  )
}
