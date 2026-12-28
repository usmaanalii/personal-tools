import { Button, IconButton } from '@scratch-pages/ui'
import {
  createQulSource,
  pageCount,
  validPage,
} from '../src/features/mushaf/mushaf-pages'
import { getQulPassagePage } from '../src/features/mushaf/qul-passage-page'
import { surahNames } from '../src/features/mushaf/surah-names'
import { usePageKeys } from '../src/features/mushaf/use-page-keys'
import { useMemo, useState } from 'react'
import {
  defaultQulEdition,
  editionLabels,
  qulEditionSchema,
} from '../src/features/mushaf/mushaf-source'
import juzStarts from '../src/features/qul/juz-starts.json'
import {
  PrototypePageMenu,
  usePrototypeSession,
} from '../src/app/prototype-layout'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { PrototypeLogo } from '../src/app/prototype-logo'
import {
  MushafPage,
  type MushafWordActivation,
} from '../src/features/mushaf/mushaf-page'
import { useWordMeaning } from '../src/features/qul/use-word-meaning'
import { Sheet, useSheetSwipe } from './sheet'
import { Sources } from './sources'
import { Selection } from './selection'

export default function QulResourceBrowser() {
  const session = usePrototypeSession()

  return (
    <Reader
      key={session?.status === 'authenticated' ? session.identity.id : 'guest'}
    />
  )
}

function Reader() {
  const [controlsOpen, setControlsOpen] = useState(true)
  const [page, setPage] = useState(() => {
    const requested = Number(new URL(location.href).searchParams.get('page'))

    return validPage(requested) ? requested : 1
  })
  const [panel, setPanel] = useState<'go' | 'explore' | 'sources'>()
  const [edition, setEdition] = useState(() =>
    qulEditionSchema.parse(defaultQulEdition),
  )
  const [destination, setDestination] = useState<string>()
  const source = useMemo(() => createQulSource(undefined, edition), [edition])
  const [word, setWord] = useState<MushafWordActivation | null>(null)
  const [playing, setPlaying] = useState<MushafWordActivation['ref']>()
  const { meaning, retryMeaning } = useWordMeaning(word)
  const swipe = useSheetSwipe('up', () =>
    setPanel(word ? 'explore' : 'sources'),
  )

  function goTo(number: number | undefined, key?: string) {
    if (!number || !validPage(number)) return

    const url = new URL(location.href)
    url.searchParams.set('page', String(number))
    history.replaceState(history.state, '', url)
    setWord(null)
    setPlaying(undefined)
    setPage(number)
    setDestination(key)
    setPanel(undefined)
  }

  usePageKeys(page, pageCount, goTo)

  function goToAayah(key: string) {
    goTo(getQulPassagePage(`${key}:1`, edition), key)
  }

  function closeSelection() {
    word?.trigger.focus({ preventScroll: true })
    setWord(null)
  }

  return (
    <main
      className={`${prototypeShellClassName} flex min-h-dvh flex-col items-center bg-ui-background text-ui-foreground font-ui-body portrait:h-dvh [@media(min-height:36rem)]:h-dvh`}
    >
      <header
        hidden={!controlsOpen}
        className="fixed inset-x-0 top-0 z-10 mx-auto w-full max-w-2xl items-center justify-between bg-ui-background px-3 py-1 shadow-ui-card not-[[hidden]]:flex"
      >
        <h1 className="m-0 flex items-center gap-1.5 font-ui-heading text-base sm:gap-2">
          <PrototypeLogo
            name="qul"
            className="size-6 shrink-0 min-[23rem]:size-7 sm:size-9"
          />

          <span>
            QUL<span className="max-sm:sr-only"> Resource Browser</span>
          </span>
        </h1>

        <div className="flex items-center gap-1">
          <IconButton
            icon="previous"
            label="Next page"
            disabled={page === pageCount}
            onClick={() => goTo(page + 1)}
          />

          <span className="text-sm font-bold">Page {page}</span>

          <IconButton
            icon="next"
            label="Previous page"
            disabled={page === 1}
            onClick={() => goTo(page - 1)}
          />
        </div>

        <PrototypePageMenu />
      </header>

      <div className="flex w-full flex-1 items-center justify-center overflow-clip [--mushaf-available-height:100cqh] portrait:[container-type:size] [@media(min-height:36rem)]:[container-type:size] [@media(min-height:36rem)]:landscape:[&>div]:max-w-(--mushaf-width-limit)">
        <MushafPage
          number={page}
          source={source}
          highlightedAyah={word ? undefined : destination}
          onPageSwipe={goTo}
          onAyahTap={() => setControlsOpen(false)}
          highlightedWords={word ? [playing ?? word.ref] : undefined}
          onWordActivate={(next) => {
            if (controlsOpen && next.ref === word?.ref) return closeSelection()

            setControlsOpen(true)
            setWord(next)
          }}
          arrowKeyNavigation
        >
          <button
            type="button"
            aria-expanded={controlsOpen}
            aria-label={
              controlsOpen ? 'Hide page controls' : 'Show page controls'
            }
            className="absolute inset-0 w-full cursor-pointer border-0 bg-transparent before:absolute before:top-1/2 before:left-1/2 before:h-dvh before:w-screen before:-translate-1/2 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ui-focus"
            onClick={() => setControlsOpen(!controlsOpen)}
          />
        </MushafPage>
      </div>

      <section
        hidden={!controlsOpen}
        {...swipe}
        aria-label="Resources"
        className="fixed inset-x-0 bottom-0 z-10 mx-auto w-full max-w-2xl touch-pan-x rounded-t-2xl border border-solid border-ui-border bg-ui-surface px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-ui-card"
      >
        <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-ui-border" />

        {word && (
          <div className="flex items-center gap-3" aria-live="polite">
            <b lang="ar" dir="rtl" className="text-2xl">
              {word.text}
            </b>

            <span className="text-sm text-ui-muted">{word.ref}</span>

            <strong className="flex-1">{meaning}</strong>

            {meaning === 'Unable to load meaning' && (
              <button type="button" onClick={retryMeaning}>
                Retry
              </button>
            )}

            <IconButton
              icon="close"
              label="Close selection"
              onClick={closeSelection}
            />
          </div>
        )}

        <div className="flex gap-2">
          <Sheet
            title="Go to"
            open={panel === 'go'}
            onOpenChange={(open) => setPanel(open ? 'go' : undefined)}
          >
            <form
              className="grid gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                goTo(Number(new FormData(event.currentTarget).get('page')))
              }}
            >
              <label htmlFor="page">Page number</label>

              <div className="flex gap-2">
                <input
                  id="page"
                  name="page"
                  type="number"
                  className="ui-field min-w-0 flex-1"
                  min={1}
                  max={pageCount}
                  defaultValue={page}
                  required
                />

                <Button type="submit">Go</Button>
              </div>

              <label htmlFor="surah">Surah</label>

              <select
                className="ui-field"
                id="surah"
                defaultValue=""
                onChange={(event) => goToAayah(event.target.value)}
              >
                <option disabled value="">
                  Choose a surah
                </option>

                {surahNames.map((name, index) => (
                  <option key={name} value={`${index + 1}:1`}>
                    {index + 1} · {name}
                  </option>
                ))}
              </select>

              <label htmlFor="juz">Juz</label>

              <select
                className="ui-field"
                id="juz"
                defaultValue=""
                onChange={(event) => goToAayah(event.target.value)}
              >
                <option disabled value="">
                  Choose a juz
                </option>

                {juzStarts.map((key, index) => (
                  <option key={key} value={key}>
                    Juz {index + 1}
                  </option>
                ))}
              </select>

              <label htmlFor="edition">Mushaf layout</label>

              <select
                id="edition"
                className="ui-field"
                value={edition}
                onChange={(event) => {
                  setEdition(qulEditionSchema.parse(event.target.value))
                  setWord(null)
                }}
              >
                {qulEditionSchema.options.map((id) => (
                  <option key={id} value={id}>
                    {editionLabels[id]}
                  </option>
                ))}
              </select>
            </form>
          </Sheet>

          {word && (
            <Sheet
              title="Explore"
              open={panel === 'explore'}
              onOpenChange={(open) => {
                setPlaying(undefined)
                setPanel(open ? 'explore' : undefined)
              }}
            >
              <Selection
                word={word}
                go={goToAayah}
                playing={playing}
                onWord={setPlaying}
              />
            </Sheet>
          )}

          <Sheet
            title="All sources"
            primary
            open={panel === 'sources'}
            onOpenChange={(open) => setPanel(open ? 'sources' : undefined)}
          >
            <Sources />
          </Sheet>
        </div>
      </section>
    </main>
  )
}
