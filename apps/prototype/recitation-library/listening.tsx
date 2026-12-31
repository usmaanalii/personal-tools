import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { WordResults } from './word-results'
import { field, LinkSheet, storageNote } from './link-sheet'
import {
  checkRecovery,
  exportLinks,
  downloadBackup,
  getBackupSchema,
  getSource,
  loadLinks,
  saveLinks,
  type Link,
} from './links'
import { Icon, Skeleton } from '@scratch-pages/ui'
import { PrototypePageMenu } from '@prototype/src/app/prototype-layout'
import { PrototypeLogo } from '@prototype/src/app/prototype-logo'
import { prototypeShellClassName } from '@prototype/src/app/prototype-shell'
import {
  type Chapter,
  getSearchResults,
} from '@prototype/src/features/quran/quran-api'
import { useChapters } from '@prototype/src/features/quran/use-chapters'
import { ChapterDiagnostics } from '@prototype/src/components/chapter-browser'
import { getRecordings, parseSelection } from './library'
import { samples } from './samples'
import { MemoSheet } from './memo-sheet'
import { CleanupSheet } from './cleanup-sheet'
import {
  loadMemos,
  getPassageLabel,
  getPlaybackTime,
  findOriginals,
  type Original,
} from './memos'
import { clock, Player, usePlayer } from './player'
import dusk from '@prototype/src/features/recitation/dusk.svg'

function getMarkerText(seconds: number, cleanup: Original['cleanup']) {
  const position = getPlaybackTime(seconds, cleanup)

  if (position === undefined) return ` · ${clock(seconds)} · Outside trim`

  return ` · ${clock(position)}`
}

function countLabel(count: number) {
  return count === 1 ? '1 recording' : `${count} recordings`
}

function getReciterLabel(name: string) {
  return name || 'Unknown reciter'
}

const searchField =
  'h-12 min-w-0 flex-1 border-0 bg-transparent px-2 text-base text-white placeholder:text-white focus:outline-none!'
const viewButton =
  'flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-solid border-[#502256]/20 bg-white px-2 text-inherit aria-pressed:border-[#502256] aria-pressed:bg-[#ead8ef] aria-pressed:font-semibold'
const row =
  'flex w-full items-center gap-3 border-0 border-b border-solid border-[#482050]/15 bg-transparent py-3 text-left text-inherit'
const disc =
  'grid size-11 shrink-0 place-items-center rounded-full border-0 bg-[#502256] text-white'

export default function RecitationLibrary() {
  const { state, retry } = useChapters()

  if (state.status === 'loading')
    return (
      <main
        className={`${prototypeShellClassName} min-h-dvh bg-[#29152f] font-ui-body text-white`}
      >
        <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
          <header
            style={{ backgroundImage: `url("${dusk}")` }}
            className="bg-cover bg-bottom px-4 pt-3 pb-28 text-center"
          >
            <div className="flex items-center justify-between gap-2">
              <PrototypeLogo name="listening" className="size-11" />

              <h1 className="m-0 text-base font-semibold">
                Recitation Library
              </h1>

              <PrototypePageMenu />
            </div>

            <Skeleton className="mx-auto mt-5 h-10 w-3/5 bg-white/25!" />

            <Skeleton className="mx-auto mt-2 mb-4 h-5 w-1/2 bg-white/25!" />

            <Skeleton className="mx-auto h-12 max-w-xs rounded-full! bg-white/25!" />
          </header>

          <p role="status" className="sr-only">
            Loading surahs…
          </p>

          <section
            aria-label="Surahs"
            aria-busy="true"
            className="-mt-5 flex-1 rounded-t-3xl bg-[#f7edfa] px-4 pt-5 sm:px-7"
          >
            <Skeleton className="mb-5 h-6 w-24 bg-[#502256]/15!" />

            {[1, 2, 3, 4, 5].map((index) => (
              <div key={index} className={row}>
                <Skeleton className="size-11 rounded-full! bg-[#502256]/15!" />

                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2 bg-[#502256]/15!" />

                  <Skeleton className="h-3 w-1/3 bg-[#502256]/10!" />
                </div>
              </div>
            ))}
          </section>
        </div>
      </main>
    )

  if (state.status !== 'ready')
    return (
      <main
        className={`${prototypeShellClassName} min-h-dvh bg-[#29152f] p-5 font-ui-body text-white`}
      >
        <div className="mx-auto max-w-xl">
          <div className="flex items-center justify-between gap-2">
            <PrototypeLogo name="listening" className="size-11" />

            <h1 className="text-xl">Recitation Library</h1>

            <PrototypePageMenu />
          </div>

          <p className="text-balance" role="alert">
            {state.message}
          </p>

          <button
            type="button"
            className="min-h-11 cursor-pointer rounded-full border-0 bg-[#f7edfa] px-5 text-base text-[#36173f]"
            onClick={retry}
          >
            Try again
          </button>

          <div className="[--theme-border:#bca4c2] [--theme-focus:white] [--theme-foreground:white] [--theme-muted:#e8d6ec] [--theme-primary:#f7edfa] [&_textarea]:bg-transparent">
            <ChapterDiagnostics diagnostic={state.diagnostic} />
          </div>
        </div>
      </main>
    )

  return (
    <Listening
      chapters={state.chapters}
      initialRef={new URLSearchParams(location.search).get('ref') ?? ''}
      onChange={(ref) =>
        history.replaceState(
          history.state,
          '',
          ref ? `?ref=${ref}` : location.pathname,
        )
      }
    />
  )
}

export function Listening({
  chapters,
  initialRef,
  onChange,
  search = getSearchResults,
}: {
  readonly search?: typeof getSearchResults
  readonly chapters: readonly Chapter[]
  readonly initialRef: string
  readonly onChange?: (ref: string) => void
}) {
  const [originals, setOriginals] = useState<readonly Original[]>([])
  const player = usePlayer(originals)
  const [initial] = useState(() => parseSelection(chapters, initialRef))
  const [chapter, setChapter] = useState(() =>
    chapters.find(({ id }) => id === initial?.[0]),
  )
  const [selected, setSelected] = useState(initial?.[1])
  const [invalid, setInvalid] = useState(Boolean(initialRef && !initial))
  const [view, setView] = useState<'library' | 'dates' | 'reciters'>('library')
  const [reciter, setReciter] = useState<string>()
  const [reciterFilter, setReciterFilter] = useState('')
  const browse = view !== 'library'
  const [words, setWords] = useState('')
  const [query, setQuery] = useState('')
  const hint = useId()
  const match = useRef<HTMLButtonElement | null>(null)

  const [filter, setFilter] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [returnTo, setReturnTo] = useState<number>()
  const focus = useCallback((node: HTMLElement | null) => node?.focus(), [])
  const [links, setLinks] = useState<readonly Link[]>([])
  const [storageError, setStorageError] = useState('')

  useEffect(() => {
    if (!chapter && words) match.current?.focus()
  }, [chapter, words])

  useEffect(() => {
    let active = true

    loadMemos(chapters)
      .then((items) => {
        if (active) setOriginals(items)
      })
      .catch(() => {
        if (active)
          setStorageError(
            'Device recordings unavailable. Check browser storage and reload.',
          )
      })

    loadLinks(chapters)
      .then((items) => {
        if (active) setLinks(items)
      })
      .catch(() => {
        if (active)
          setStorageError(
            'Device links unavailable. Check browser storage and reload.',
          )
      })

    return () => {
      active = false
    }
  }, [chapters])

  const recordings = [
    ...originals,
    ...samples,
    ...links.map((link) => ({
      ...link,
      source: new URL(link.url).hostname,
      passages: [link],
    })),
  ]
  const results =
    view === 'dates'
      ? findOriginals(originals, filter).map((recording) => ({
          recording,
          matches: recording.passages,
        }))
      : chapter && getRecordings(recordings, chapter.id, selected)

  function getReciter(item: (typeof recordings)[number]) {
    if ('memo' in item) return item.memo.reciter
    if ('reciter' in item) return item.reciter

    return item.source
  }

  const findingReciter = view === 'reciters'
  const reciters = [...new Set(recordings.map(getReciter))].sort()
  const visibleReciters = reciters.filter((name) => {
    if (reciter !== undefined) return name === reciter

    return getReciterLabel(name)
      .toLowerCase()
      .includes(reciterFilter.trim().toLowerCase())
  })

  const listTitle = words ? 'Word matches' : 'Surahs'
  const heading = results ? countLabel(results.length) : listTitle
  const first = Math.max(
    1,
    Math.min((selected ?? 1) - 2, (chapter?.verses ?? 6) - 5),
  )

  function openReciter(name: string) {
    setInvalid(false)
    setReciterFilter('')
    setReciter(name)
    setView('reciters')
  }

  function select(surah: number, aayah: number) {
    setView('library')
    setInvalid(false)
    setChapter(chapters.find(({ id }) => id === surah))

    setSelected(aayah)
    onChange?.(`${surah}:${aayah}`)
  }

  function saved(original: Original) {
    setOriginals((items) => [
      original,
      ...items.filter((item) => item.memo.id !== original.memo.id),
    ])

    const previous = originals.find((item) => item.memo.id === original.memo.id)

    if (
      findingReciter ||
      (previous && previous.memo.reciter !== original.memo.reciter)
    )
      return openReciter(original.memo.reciter)

    const first = original.passages[0]

    if (first) select(first.surah, first.first)
  }

  async function save(link: Link) {
    const next = [link, ...links.filter((item) => item.id !== link.id)]

    await saveLinks(links, next)
    setLinks(next)
    setStorageError('')

    const previous = links.find((item) => item.id === link.id)

    if (findingReciter || (previous && previous.reciter !== link.reciter))
      return openReciter(link.reciter)

    select(link.surah, link.first)
  }

  async function restore(file: File) {
    try {
      const backup = getBackupSchema(chapters).parse(
        JSON.parse(await file.text()),
      )

      await checkRecovery(chapters)
      await saveLinks(links, backup.links)
      setLinks(backup.links)
      setStorageError('')
    } catch {
      setStorageError(
        'Restore failed. Check the backup and available space. No links changed.',
      )
    }
  }

  return (
    <main
      className={`${prototypeShellClassName} min-h-dvh bg-[#29152f] font-[system-ui,sans-serif] leading-normal text-[#36173f] [&_button]:cursor-pointer [&_button]:font-[family-name:inherit] [&_button]:text-base [&_button:hover]:brightness-90 [&_:focus-visible]:outline-solid [&_:focus-visible]:outline-3 [&_:focus-visible]:outline-offset-2`}
    >
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col bg-[#432048]">
        <header
          style={{ backgroundImage: `url("${dusk}")` }}
          className={`bg-cover bg-bottom px-4 pt-3 text-center text-white ${expanded ? 'pb-10 bg-[#321932]/80 bg-blend-multiply' : 'pb-28'}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {chapter || words ? (
              <button
                type="button"
                aria-label={
                  chapter && words ? 'Back to search results' : 'Back to surahs'
                }
                className="grid size-11 place-items-center border-0 bg-transparent text-white"
                onClick={() => {
                  if (!chapter) {
                    setWords('')
                    setQuery('')
                  }

                  setReturnTo(words ? undefined : chapter?.id)
                  setView('library')
                  setSelected(undefined)
                  setChapter(undefined)
                  setInvalid(false)
                  setExpanded(false)
                  onChange?.('')
                }}
              >
                <Icon name="back" />
              </button>
            ) : (
              <PrototypeLogo name="listening" className="size-11" />
            )}

            <span className="font-semibold">Recitation Library</span>

            <PrototypePageMenu />
          </div>

          <h1
            className={
              expanded
                ? 'sr-only'
                : 'mt-5 mb-1 wrap-anywhere font-serif text-4xl'
            }
          >
            {chapter?.name ?? 'My recitations'}
          </h1>

          <div className={expanded ? 'sr-only' : 'mb-4'}>
            {selected
              ? `Aayah ${selected}`
              : 'On this device · Synthetic samples'}
          </div>

          <form
            key={findingReciter ? 'reciters' : chapter?.id}
            className="mx-auto flex max-w-xs items-center rounded-full border border-solid border-white/80 bg-[#311535]/80 px-3 has-[input:focus]:border-white has-[input:focus]:outline-2 has-[input:focus]:outline-solid has-[input:focus]:outline-offset-2 has-[input:focus]:outline-white"
            onSubmit={(event) => {
              event.preventDefault()

              const onlyReciter =
                visibleReciters.length === 1 ? visibleReciters[0] : undefined

              if (findingReciter && onlyReciter !== undefined)
                return openReciter(onlyReciter)

              if (findingReciter) return

              const text = String(
                new FormData(event.currentTarget).get('number'),
              ).trim()
              const ref = parseSelection(chapters, text, chapter?.id)
              const exactName = reciters.find(
                (name) =>
                  getReciterLabel(name).toLowerCase() === text.toLowerCase(),
              )

              if (!ref && exactName !== undefined) {
                setQuery('')

                return openReciter(exactName)
              }

              if (!chapter && !text.includes(':') && /\p{L}/u.test(text)) {
                setInvalid(false)
                setView('library')
                setWords(text)

                return
              }

              if (!ref) return setInvalid(true)

              if (!chapter) setQuery('')

              event.currentTarget.reset()
              select(...ref)
            }}
          >
            <Icon name="search" />

            <span className="sr-only" id={hint}>
              Enter a reference such as 2:255 or search Quran words in Arabic or
              English.
            </span>

            {findingReciter ? (
              <input
                value={reciterFilter}
                onChange={(event) => {
                  setReciter(undefined)
                  setReciterFilter(event.target.value)
                }}
                dir="auto"
                aria-label="Find a reciter"
                placeholder="Find a reciter"
                className={searchField}
              />
            ) : (
              <input
                ref={chapter && !selected ? focus : undefined}
                name="number"
                value={chapter ? undefined : query}
                onChange={(event) => {
                  if (chapter) return

                  setWords('')
                  setQuery(event.target.value)
                }}
                dir="auto"
                aria-describedby={chapter ? undefined : hint}
                aria-label={chapter ? 'Jump to aayah' : 'Search by reference'}
                inputMode={chapter ? 'numeric' : 'text'}
                placeholder={
                  chapter ? `Aayah 1–${chapter.verses}` : '2:255 or Quran words'
                }
                className={searchField}
              />
            )}

            <button
              aria-label="Go"
              type="submit"
              className="grid size-11 place-items-center rounded-full border-0 bg-transparent text-white focus-visible:outline-white"
            >
              <Icon name="next" />
            </button>
          </form>

          {invalid && (
            <p
              role="alert"
              className="mx-auto max-w-xs rounded-lg bg-[#311535] p-2"
            >
              {chapter
                ? `Enter an aayah from 1 to ${chapter.verses}.`
                : 'Enter a reference such as 2:255.'}
            </p>
          )}
        </header>

        <section className="-mt-5 flex-1 rounded-t-3xl bg-[#f7edfa] px-4 pb-28 sm:px-7">
          {chapter && !browse && (
            <div className="sticky top-0 z-10 flex items-center justify-between rounded-t-3xl bg-[#f7edfa] text-sm font-semibold">
              <span>
                {chapter.id}:{selected ?? `1–${chapter.verses}`} ·{' '}
                {links.length || originals.length
                  ? 'On device and samples'
                  : 'Synthetic tones'}
              </span>

              <button
                type="button"
                aria-expanded={expanded}
                aria-label={expanded ? 'Collapse results' : 'Expand results'}
                className="grid size-11 shrink-0 place-items-center border-0 bg-transparent text-inherit"
                onClick={() => setExpanded(!expanded)}
              >
                <span className={expanded ? 'rotate-90' : '-rotate-90'}>
                  <Icon name="next" />
                </span>
              </button>
            </div>
          )}

          {chapter && !browse && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-1">
              {Array.from(
                { length: Math.min(6, chapter.verses) },
                (_, index) => first + index,
              ).map((number) => {
                const count = getRecordings(
                  recordings,
                  chapter.id,
                  number,
                ).length

                return (
                  <button
                    type="button"
                    key={number}
                    aria-label={`${number}, ${countLabel(count)}`}
                    aria-pressed={selected === number}
                    onClick={() => select(chapter.id, number)}
                    className="grid min-h-14 place-items-center rounded-xl border-0 bg-white/70 px-0 py-1 font-semibold text-inherit aria-pressed:bg-[#502256] aria-pressed:text-white"
                  >
                    {number}

                    <span
                      aria-hidden="true"
                      className="text-xs tracking-widest"
                    >
                      {count > 3 ? count : '●'.repeat(count) || '–'}
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          <div className="my-3 flex flex-wrap items-center justify-between gap-2">
            <h2
              className="m-0 scroll-mt-16 text-xl"
              tabIndex={-1}
              ref={chapter && words ? focus : undefined}
              aria-live="polite"
            >
              {view === 'reciters' ? 'Reciters' : heading}
            </h2>

            {chapter && !browse && (
              <LinkSheet
                chapters={chapters}
                surah={chapter.id}
                aayah={selected ?? 1}
                onSave={save}
              />
            )}
          </div>

          {words && (
            <div hidden={Boolean(chapter) || browse}>
              <WordResults
                key={words}
                query={words}
                getResults={search}
                onSelect={(surah, aayah, trigger) => {
                  match.current = trigger
                  select(surah, aayah)
                }}
              />
            </div>
          )}

          {storageError && <p aria-live="polite">{storageError}</p>}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {links.length > 0 ? (
              <button
                className="min-h-11 border-0 bg-transparent text-inherit underline"
                type="button"
                onClick={() => exportLinks(links)}
              >
                Export links
              </button>
            ) : (
              <details>
                <summary className="min-h-11 cursor-pointer leading-11">
                  Restore links
                </summary>

                <p>{storageNote}</p>

                <label>
                  Restore links
                  <input
                    className="block min-h-11 max-w-full text-base"
                    type="file"
                    accept=".json"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ''

                      if (file) void restore(file)
                    }}
                  />
                </label>
              </details>
            )}

            <MemoSheet
              chapters={chapters}
              surah={chapter?.id ?? 1}
              aayah={selected ?? 1}
              onSave={saved}
            />
          </div>

          <fieldset
            aria-label="Library views"
            className="m-0 mt-3 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2 border-0 p-0"
          >
            <button
              type="button"
              aria-pressed={view === 'dates'}
              className={viewButton}
              onClick={() => {
                setView(view === 'dates' ? 'library' : 'dates')
                setFilter('')
              }}
            >
              {view === 'dates' && <Icon name="check" />}
              Recordings
            </button>

            <button
              type="button"
              aria-pressed={view === 'reciters'}
              className={viewButton}
              onClick={() => {
                setReciter(undefined)
                setReciterFilter('')
                setInvalid(false)
                setView(view === 'reciters' ? 'library' : 'reciters')
              }}
            >
              {findingReciter && <Icon name="check" />}
              Reciters
            </button>
          </fieldset>

          {view === 'dates' && (
            <label className="mt-3 block">
              Find by date or place
              <input
                type="search"
                className={field}
                value={filter}
                placeholder="YYYY-MM-DD or place"
                onChange={(event) => setFilter(event.target.value)}
              />
            </label>
          )}

          {!chapter &&
            !words &&
            !browse &&
            chapters.map((item) => (
              <button
                type="button"
                key={item.id}
                ref={returnTo === item.id ? focus : undefined}
                onClick={() => {
                  setInvalid(false)
                  setChapter(item)
                }}
                className={row}
              >
                <span className={disc}>{item.id}</span>

                <span className="flex-1">
                  <strong>{item.name}</strong>

                  <span className="block text-sm">Aayah 1–{item.verses}</span>
                </span>

                <span className="text-sm">
                  {getRecordings(recordings, item.id).length} saved
                </span>

                <Icon name="next" />
              </button>
            ))}

          {findingReciter && !visibleReciters.length && (
            <p role="status">No matching reciters.</p>
          )}

          {findingReciter &&
            visibleReciters.map((name) => {
              const items = recordings.filter(
                (item) => getReciter(item) === name,
              )
              const open = reciter === name

              return (
                <div key={name}>
                  <button
                    type="button"
                    className={row}
                    aria-expanded={open}
                    ref={open ? focus : undefined}
                    onClick={() => {
                      if (open) return setReciter(undefined)

                      openReciter(name)
                    }}
                  >
                    <strong className="min-w-0 flex-1 wrap-anywhere" dir="auto">
                      {getReciterLabel(name)}
                    </strong>{' '}
                    <span className="text-sm">{countLabel(items.length)}</span>
                    <span className={open ? 'rotate-90' : ''}>
                      <Icon name="next" />
                    </span>
                  </button>

                  {open &&
                    chapters.map(({ id, name }) => {
                      const entries = getRecordings(items, id)

                      if (!entries.length) return null

                      return (
                        <section key={id}>
                          <h3 className="mb-0 text-base">
                            {name} · {countLabel(entries.length)}
                          </h3>

                          {renderRecordings(entries)}
                        </section>
                      )
                    })}
                </div>
              )
            })}

          {view !== 'reciters' && results && renderRecordings(results)}
        </section>

        <Player player={player} />
      </div>
    </main>
  )

  function renderRecordings(entries: NonNullable<typeof results>) {
    return entries.map(({ recording, matches }) =>
      'id' in recording ? (
        <div key={recording.id} className={row}>
          <div className="min-w-0 flex-1 wrap-anywhere">
            <strong>{recording.reciter || recording.source}</strong>

            <div>
              {recording.surah}:{recording.first}–{recording.last}
            </div>

            <a
              className="inline-flex min-h-11 items-center text-inherit"
              href={getSource(recording)}
              target="_blank"
              rel="noreferrer"
            >
              Open source
            </a>
          </div>

          <LinkSheet
            chapters={chapters}
            surah={recording.surah}
            aayah={recording.first}
            item={recording}
            onSave={save}
          />
        </div>
      ) : (
        <div
          className={row}
          key={'memo' in recording ? recording.memo.id : recording.source}
        >
          <button
            type="button"
            className={disc}
            aria-label={`Play ${recording.source}`}
            onClick={() => player.start(recording)}
          >
            <Icon name="play" />
          </button>

          <div className="min-w-0 flex-1 wrap-anywhere">
            <strong>{recording.source}</strong>

            {'memo' in recording && (
              <div>
                {recording.memo.date || 'Date unknown'} ·{' '}
                {recording.memo.place || 'Place unknown'}
              </div>
            )}

            {matches.map((range) => (
              <div
                key={
                  'key' in range && typeof range.key === 'string'
                    ? range.key
                    : getPassageLabel(range)
                }
              >
                {getPassageLabel(range)}

                {'seconds' in range &&
                  typeof range.seconds === 'number' &&
                  getMarkerText(
                    range.seconds,
                    'cleanup' in recording ? recording.cleanup : undefined,
                  )}
              </div>
            ))}

            {'memo' in recording && (
              <>
                <CleanupSheet
                  original={recording}
                  onOpen={player.stop}
                  onSave={(updated) =>
                    setOriginals((items) =>
                      items.map((item) =>
                        item.memo.id === updated.memo.id ? updated : item,
                      ),
                    )
                  }
                />

                <MemoSheet
                  chapters={chapters}
                  surah={chapter?.id ?? 1}
                  aayah={selected ?? 1}
                  original={recording}
                  onSave={saved}
                />

                <button
                  type="button"
                  className="min-h-11 border-0 bg-transparent text-inherit underline"
                  onClick={() =>
                    downloadBackup(
                      JSON.stringify(recording.memo),
                      `markers-${recording.memo.id.slice(0, 8)}.json`,
                    )
                  }
                >
                  Export markers
                </button>
              </>
            )}

            {'waveform' in recording && (
              <img
                src={recording.waveform}
                alt=""
                className="block h-4 w-full"
              />
            )}
          </div>

          {'seconds' in recording && (
            <span className="text-sm tabular-nums">
              {clock(recording.seconds)}
            </span>
          )}
        </div>
      ),
    )
  }
}
