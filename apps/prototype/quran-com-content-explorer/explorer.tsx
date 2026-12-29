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
import { usePageKeys } from '../src/features/mushaf/use-page-keys'
import {
  type MushafAyahActivation,
  type MushafWordActivation,
  validPage,
} from '../src/features/mushaf/mushaf-page'
import { ReadingPage } from '../src/features/mushaf/reading-page'
import { useReadingControls } from '../src/features/mushaf/reading-controls'
import { ReadingMenuLinks } from '../src/features/mushaf/reading-menu-links'
import { editionLabels } from '../src/features/mushaf/mushaf-source'
import { Catalogue } from './catalogue'
import { Details, type DetailTool } from './details'
import { getPassagePages } from '../src/features/study/study-mushaf-location'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { StudyQuerySchema } from '@scratch-pages/api-contracts/quran-explorer'
import { z } from 'zod'
import { Recitation, Qiraat } from './audio'
import { Study } from './study'
import { Translation } from './translation'
import { Sources } from './sources'
import { QuranSearch } from './search'
import { useAccountQueryClient } from '../src/app/use-account-query-client'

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

const visit = StudyQuerySchema.partial().extend({
  search: z.string().optional(),
  ref: wordReferenceSchema.optional(),
  text: z.string(),
  scroll: z.number(),
  related: z.boolean(),
})

export default function QuranComContentExplorer() {
  const edition = useReadingEdition()
  const reading = useReadingControls('Quran.com Content Explorer')
  const [controlsOpen, setControlsOpen] = useState(true)
  const searchClient = useAccountQueryClient()
  const [source] = useState(() => createEditionSource(edition))
  const [word, setWord] = useState<
    MushafWordActivation | MushafAyahActivation | null
  >(null)
  const [requested, setPage] = useState(() => getPage(source.pageCount))
  const page = requested ?? 1
  const [input, setInput] = useState(String(page))
  const [tab, setTab] = useState('Explore')
  const [tool, setTool] = useState<DetailTool>()
  const [study, setStudy] = useState('')
  const [restored, setRestored] = useState({ query: '', revision: 0 })
  const [jumpError, setJumpError] = useState(false)
  const jump = useRef<AbortController | null>(null)
  const go = useRef<HTMLButtonElement>(null)
  const scroll = useRef(0)
  const [operation, setOperation] = useState('')
  const dismiss = useRef<HTMLButtonElement>(null)
  const selectedWord = useRef<HTMLButtonElement>(null)
  const apiTab = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  const ref = word && 'ref' in word ? word.ref : undefined
  const marker = word && 'ayah' in word ? word.ayah : undefined
  const aayah = marker ?? ref?.split(':').slice(0, 2).join(':')
  const showTools = aayah && tab !== 'Search'

  useEffect(() => {
    if (panel.current) panel.current.scrollTop = scroll.current
    scroll.current = 0
    setJumpError(false)
    jump.current?.abort()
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
    setTool(undefined)
    setInput(String(number ?? 1))
    setWord(null)
  }, [])

  useEffect(() => {
    const restore = (event: PopStateEvent) => {
      showPage(getPage(source.pageCount))
      const parsed = visit.safeParse(event.state)
      const trigger = go.current

      if (!parsed.success || !trigger) return

      const data = parsed.data
      const selection = { trigger, keyboard: false, text: data.text }
      scroll.current = data.scroll

      if (data.ref) setWord({ ...selection, ref: data.ref })
      else if (data.ayah) setWord({ ...selection, ayah: data.ayah })

      setStudy(data.view ?? '')

      if (data.search) {
        const query = data.search
        setRestored((previous) => ({ query, revision: previous.revision + 1 }))
        setTab('Search')
        return
      }

      setTab('Explore')
      setTool(data.related ? 'verse' : 'study')
    }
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

  async function openPassage(key: string, search?: string) {
    if (!go.current) return

    jump.current?.abort()
    const controller = new AbortController()
    jump.current = controller
    const [surah = 0, start = 0] = key.split(':').map(Number)
    setJumpError(false)

    try {
      const [destination] = await getPassagePages(
        source,
        { surah, start, end: start },
        controller.signal,
      )

      if (!destination || controller.signal.aborted) return

      history.replaceState(
        {
          ayah: aayah,
          ref,
          text: word?.text ?? '',
          view: study || undefined,
          search,
          scroll: panel.current?.scrollTop ?? 0,
          related: false,
        },
        '',
      )
      const url = new URL(location.href)
      url.searchParams.set('page', String(destination))
      const text = start.toLocaleString('ar-EG')
      history.pushState(
        { ayah: key, view: study || undefined, text, scroll: 0, related: true },
        '',
        url,
      )
      showPage(destination)
      setTab('Explore')
      setWord({ ayah: key, text, trigger: go.current, keyboard: false })
      setTool('verse')
      dismiss.current?.focus()
    } catch {
      if (!controller.signal.aborted) setJumpError(true)
    }
  }

  usePageKeys(page, source.pageCount, navigate)

  function close() {
    const trigger = selectedWord.current ?? word?.trigger
    trigger?.focus()
    setTool(undefined)
    setWord(null)
    openTab('Explore')
  }

  return (
    <main
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) close()
      }}
      data-adaptive={reading.layout === 'adaptive'}
      className={`${prototypeShellClassName} flex min-h-dvh flex-col bg-ui-background font-ui-body text-ui-foreground data-[adaptive=true]:h-dvh portrait:h-dvh [@media(min-height:36rem)]:h-dvh lg:[--reading-sidebar:26rem]`}
    >
      <header
        hidden={!controlsOpen}
        className="fixed inset-x-0 top-0 z-10 mx-auto max-w-2xl bg-ui-surface px-3 py-1 shadow-ui-card lg:left-auto lg:w-[26rem] max-sm:[&_button[aria-haspopup=dialog]_span]:hidden"
      >
        <PrototypeTitleRow
          links={<ReadingMenuLinks reading={reading} page={page} />}
        >
          <h1 className="m-0 flex min-w-0 items-center gap-1.5 text-sm font-semibold sm:gap-2">
            <PrototypeLogo
              name="explorer"
              className="size-6 shrink-0 min-[23rem]:size-7 sm:size-9"
            />

            <span className="max-[23rem]:sr-only">
              <span className="max-sm:sr-only lg:sr-only">
                Quran.com Content{' '}
              </span>
              Explorer
            </span>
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

      <ReadingPage
        reading={reading}
        controlsOpen={controlsOpen}
        setControlsOpen={setControlsOpen}
        number={page}
        source={source}
        onPageSwipe={navigate}
        highlightedWords={ref ? [ref] : undefined}
        onWordElement={(reference, element) => {
          if (reference === ref) selectedWord.current = element
        }}
        highlightedAyah={marker}
        onAyahActivate={(next) => {
          if (controlsOpen && marker === next.ayah) return close()

          setWord(next)
          setTool(tool ?? 'verse')
          openTab('Explore')
        }}
        onWordActivate={(next) => {
          if (controlsOpen && ref === next.ref) return close()

          if (tab === 'Search') openTab('Explore')

          setWord(next)
        }}
      />

      <aside
        data-adaptive={reading.layout === 'adaptive'}
        hidden={!controlsOpen}
        ref={panel}
        data-open={Boolean(word) || tab !== 'Explore' || requested === null}
        className="group fixed inset-x-0 bottom-0 z-10 mx-auto max-h-[60dvh] max-w-2xl overflow-y-auto border-0 border-solid border-ui-border bg-ui-surface px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-ui-card max-lg:rounded-t-ui-card max-lg:border-t max-lg:data-[open=false]:max-h-25 max-lg:data-[open=false]:pt-1 max-lg:data-[adaptive=true]:static max-lg:data-[adaptive=true]:w-full max-lg:data-[adaptive=true]:shrink-0 lg:top-14 lg:left-auto lg:w-[26rem] lg:max-h-none lg:border-l lg:px-6"
      >
        {requested === null && (
          <p role="status" className="text-center">
            Invalid page. Showing page 1 of {source.pageCount}.
          </p>
        )}

        <nav
          aria-label="Page navigation"
          className="flex items-center justify-center gap-1"
        >
          <IconButton
            icon="previous"
            label="Next page"
            disabled={page === source.pageCount}
            onClick={() => navigate(page + 1)}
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
            <Button ref={go} type="submit">
              Go
            </Button>
          </form>

          <IconButton
            icon="next"
            label="Previous page"
            disabled={page === 1}
            onClick={() => navigate(page - 1)}
          />
        </nav>

        {word ? (
          <div className="flex items-center justify-between">
            <div>
              <span lang="ar" dir="rtl" className="block text-xl">
                {surahNames[Number(aayah?.split(':')[0]) - 1]}
              </span>

              <span className="text-sm text-ui-muted">
                {ref ?? `Aayah ${marker}`}
              </span>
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
          <h2 className="my-1 text-xl max-lg:group-data-[open=false]:hidden">
            Page {page}
          </h2>
        )}

        <p className="my-2 text-sm text-ui-muted max-lg:group-data-[open=false]:hidden">
          {editionLabels[edition]} · page {page}
        </p>

        <TabsRoot value={tab} onValueChange={openTab}>
          <TabsList
            aria-label="Explorer tools"
            className="flex justify-between border-0 border-b border-solid border-ui-border [&>button]:px-2 max-sm:[&>button]:text-sm"
          >
            <TabsTrigger value="Explore">Explore</TabsTrigger>

            <TabsTrigger value="Search">Search</TabsTrigger>

            <TabsTrigger value="Sources">Sources</TabsTrigger>

            <TabsTrigger value="API" ref={apiTab}>
              API
            </TabsTrigger>
          </TabsList>

          <TabsContent
            value="Search"
            forceMount
            className="data-[state=inactive]:hidden"
            hidden={tab !== 'Search'}
          >
            <QuranSearch
              client={searchClient}
              key={restored.revision}
              initialQuery={restored.query}
              open={openPassage}
            />
          </TabsContent>

          {showTools && (
            <Study
              ayah={aayah}
              tab={tab}
              active={tool === 'study'}
              view={study}
              open={openPassage}
              onSelect={(value) => {
                setStudy(value)
                setTool(value ? 'study' : undefined)
              }}
            />
          )}

          {aayah && tab === 'Explore' && (
            <div className="grid grid-cols-2 gap-2">
              <Button
                size="compact"
                aria-pressed={tool === 'audio'}
                variant={tool === 'audio' ? 'primary' : 'outline'}
                onClick={() => setTool(tool === 'audio' ? undefined : 'audio')}
              >
                Audio
              </Button>

              <Button
                size="compact"
                aria-pressed={tool === 'qiraat'}
                variant={tool === 'qiraat' ? 'primary' : 'outline'}
                onClick={() =>
                  setTool(tool === 'qiraat' ? undefined : 'qiraat')
                }
              >
                Qira’at
              </Button>
            </div>
          )}

          {showTools && tool === 'qiraat' && tab !== 'Sources' && (
            <Qiraat inspect={tab === 'API'} />
          )}

          {showTools && tool === 'audio' && (
            <Recitation
              ayah={aayah}
              position={ref?.split(':')[2]}
              text={word?.text}
              tab={tab}
            />
          )}

          {jumpError && (
            <p role="alert">Could not open the passage. Try again.</p>
          )}

          {showTools && (
            <Details
              ayah={aayah}
              selected={word && 'ref' in word ? word : undefined}
              tab={tab}
              tool={tool}
              setView={setTool}
            />
          )}

          {tool === 'translation' && showTools && (
            <Translation ayah={aayah} inspect={tab === 'API'} />
          )}

          <TabsContent value="Explore">
            <p className="text-sm leading-relaxed text-ui-muted">
              {word
                ? `Explore APIs for aayah ${aayah}.`
                : 'Select a word or an aayah marker on the page.'}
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
            <Catalogue
              initialQuery={operation || (tool === 'qiraat' ? 'qiraat' : '')}
              aayah={aayah}
            />
          </TabsContent>
        </TabsRoot>
      </aside>
    </main>
  )
}
