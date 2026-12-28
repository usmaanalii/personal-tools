import { useState, useEffect } from 'react'
import { useEngine } from '../src/features/recitation/engine'
import { useSelection } from '../src/features/recitation/selection'
import { DialogClose, Icon } from '@scratch-pages/ui'
import {
  PrototypeTitleRow,
  PrototypeToolbarSlot,
} from '../src/app/prototype-layout'
import { MushafPage } from '../src/features/mushaf/mushaf-page'
import { initialProgress } from '../src/features/recitation/recall'
import { PrototypeLogo } from '../src/app/prototype-logo'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { analyse } from '../src/features/recitation/recognition'
import { Saved } from './saved'
import { usePreparedPages } from '../src/features/recitation/prepared-pages'
import {
  loadTakes,
  updateReview,
  type ReviewEdit,
  saveTake,
  deleteTake,
  getTakeName,
  type SavedTake,
} from './takes'
import { Compare } from './compare'
import { Review } from './review'
import { Recorder } from './recorder'

const primary =
  'rounded-xl border-0 bg-green-900 px-4 py-3 text-base font-bold text-white'

export default function TilawaLab() {
  const { engine, busy, setBusy, error, setError, prepare } = useEngine()
  const [recording, setRecording] = useState(false)
  const {
    choosing,
    setChoosing,
    plan,
    source,
    page,
    last,
    free,
    valid,
    title,
    selector,
  } = useSelection(!!busy || recording, true)
  const [progress, setProgress] = useState(initialProgress)
  const [loaded, setLoaded] = useState<number>()
  const position = plan.words[Math.max(0, progress.through)]
  const number = position ? plan.pageOf(position) : 1
  const waitingForPage =
    engine && !free && !recording && !choosing && loaded !== number
  const range = page && valid && last > Number(page)
  const label =
    range && !recording ? `Pages ${Number(page)}–${last}` : `Page ${number}`
  const [takes, setTakes] = useState<readonly SavedTake[]>([])
  const [selected, select] = useState<number>()
  const [tab, setTab] = useState('Record')
  const pages = usePreparedPages(
    source,
    engine && !choosing && !free && tab === 'Record' ? plan : null,
  )
  const take = takes.find((item) => item.id === selected) ?? takes[0]

  useEffect(() => {
    if (!globalThis.indexedDB) return
    void loadTakes()
      .then(setTakes)
      .catch(() =>
        setError('Could not open local recordings. Check browser storage.'),
      )
  }, [setError])

  function open(item: SavedTake) {
    select(item.id)
    setTab('Review')
  }

  async function save(edit: ReviewEdit) {
    if (!take) return

    try {
      const item = await updateReview(take.id, edit)

      if (!item) throw new Error('This take was deleted.')

      setTakes((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...item, audio: entry.audio } : entry,
        ),
      )
    } catch {
      setError(
        'Review not saved. Check browser storage or refresh to see whether this take was deleted.',
      )
    }
  }

  async function remove(id: number) {
    try {
      await deleteTake(id)
      setTakes((current) => current.filter((item) => item.id !== id))
    } catch {
      setError('Could not delete this take.')
    }
  }

  async function checkMistakes() {
    if (!engine || !take || busy) return

    setBusy('Checking your recitation…')
    setError('')

    try {
      const result = await analyse(engine, take.audio, take.passage)
      await save((current) => ({
        ...current,
        checked: true,
        flags: result.flags,
        matched: result.matched,
        verses: current.page ? current.verses : result.verses,
      }))
      setTab('Review')
    } catch {
      setError(
        'Could not check this recording. Your saved audio is still available.',
      )
    } finally {
      setBusy('')
    }
  }

  const experiment = take?.checked === false && engine && (
    <div className="flex items-center justify-between gap-2 border-y border-ui-border py-1">
      <span className="text-sm">Experimental</span>

      <button
        type="button"
        className="border-0 bg-transparent px-2 text-base text-inherit underline"
        disabled={!!busy}
        onClick={checkMistakes}
      >
        Check mistakes
      </button>
    </div>
  )

  async function review(audio: Blob, duration?: number) {
    if (!engine) return

    setBusy('Saving recording…')
    setError('')
    try {
      const length =
        duration ??
        (
          await new OfflineAudioContext(1, 1, 16000).decodeAudioData(
            await audio.arrayBuffer(),
          )
        ).duration
      const item: SavedTake = {
        audio,
        duration: length,
        passage: free ? null : plan.passage,
        verses: free ? [] : plan.verses,
        matched: false,
        flags: [],
        checked: false,
        ...(page ? { page: Number(page), endPage: last } : {}),
        id: Date.now(),
        decisions: {},
        missed: [],
      }

      await saveTake(item)
      setTakes((current) => [item, ...current])
      setChoosing(false)
      select(item.id)
      setTab('Saved')
    } catch (reason) {
      setError(
        `Could not save this take. Check storage or try a WAV file. ${String(reason)}`,
      )
    } finally {
      setBusy('')
    }
  }

  return (
    <main
      className={`${prototypeShellClassName} min-h-dvh bg-ui-surface px-3 font-ui-body text-ui-foreground **:focus-visible:outline-3 **:focus-visible:outline-offset-2 **:focus-visible:outline-ui-focus [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:font-semibold [&_button]:disabled:opacity-60`}
    >
      <div className="mx-auto flex h-dvh max-w-xl flex-col pb-[max(12px,env(safe-area-inset-bottom))]">
        <header className="border-b border-ui-border py-2">
          <PrototypeTitleRow
            links={
              <>
                <DialogClose
                  disabled={recording || !!busy}
                  className="min-h-11 bg-transparent text-left text-base"
                  onClick={() => {
                    setChoosing(false)
                    setTab('Compare')
                  }}
                >
                  View recordings
                </DialogClose>

                <PrototypeToolbarSlot />
              </>
            }
          >
            <div className="flex w-11 shrink-0 items-center justify-center min-[24rem]:w-20 min-[24rem]:justify-start">
              <PrototypeLogo name="tilawa" className="size-8" />
            </div>

            <button
              type="button"
              disabled={recording || !!busy}
              aria-expanded={choosing}
              className="grid min-w-0 justify-items-center border-0 bg-transparent text-inherit"
              onClick={() => {
                setLoaded(undefined)
                setProgress(initialProgress)
                setTab('Record')
                setChoosing(!choosing)
              }}
            >
              <span className="flex items-center gap-1 font-serif text-xl">
                {free ? 'Free recitation' : title}

                <span className="rotate-90">
                  <Icon name="next" />
                </span>
              </span>

              {!free && <span className="text-sm font-normal">{label}</span>}
            </button>
          </PrototypeTitleRow>
        </header>

        {(tab === 'Compare' || tab === 'Review') && (
          <nav
            aria-label="Tilawa Lab"
            className="mt-4 grid grid-cols-3 border-b border-stone-300"
          >
            {['Record', 'Review', 'Compare'].map((name) => (
              <button
                key={name}
                type="button"
                className="border-0 border-b-4 border-solid border-transparent bg-transparent text-base text-green-950 aria-pressed:border-green-800"
                aria-pressed={tab === name}
                disabled={recording || !!busy || (!take && name === 'Review')}
                onClick={() => {
                  setProgress(initialProgress)
                  setTab(name)
                }}
              >
                {name}
              </button>
            ))}
          </nav>
        )}

        {busy && <p role="status">{busy}</p>}

        {error && (
          <p role="alert" className="break-words text-red-800">
            {error}
          </p>
        )}

        {tab === 'Compare' && (
          <Compare takes={takes} open={open} remove={remove} />
        )}

        {tab === 'Review' && experiment}

        {tab === 'Review' && take && (
          <Review
            key={take.id}
            name={getTakeName(takes.length - takes.indexOf(take))}
            take={take}
            save={save}
          />
        )}

        {(tab === 'Record' || tab === 'Saved') && (
          <section className="relative flex flex-1 flex-col">
            <h1 className="sr-only">New take</h1>

            {selector}

            {!choosing && engine && !free && (
              <div className="flex flex-1 items-center justify-center [container-type:size] [--mushaf-available-height:100cqh] [&>.mushaf-sheet]:max-w-(--mushaf-width-limit)">
                <MushafPage
                  number={number}
                  source={source}
                  onPageReady={(page) => setLoaded(page.number)}
                  recall={{
                    ...progress,
                    visible: new Set(plan.words.slice(0, progress.through + 1)),
                  }}
                />
              </div>
            )}

            {tab === 'Saved' && take && (
              <Saved
                take={take}
                busy={busy}
                again={() => {
                  setProgress(initialProgress)
                  setTab('Record')
                }}
                recordings={() => setTab('Compare')}
                review={() => open(take)}
              >
                {experiment}
              </Saved>
            )}

            {tab === 'Record' && (
              <fieldset
                disabled={!!busy || !valid || !!waitingForPage}
                className="mx-0 mt-auto grid min-w-0 gap-3 border-0 border-t border-solid border-ui-border px-0 pt-3"
              >
                {pages === 'preparing' && (
                  <p role="status">
                    Preparing selected pages for offline reading…
                  </p>
                )}

                {pages === 'failed' && (
                  <p role="alert">
                    Some pages are unavailable. Reconnect, then open the passage
                    selector and choose Done to retry.
                  </p>
                )}

                {engine && !choosing && pages === 'ready' && (
                  <Recorder
                    engine={engine}
                    plan={free ? null : plan}
                    progress={progress}
                    setProgress={setProgress}
                    finish={review}
                    active={setRecording}
                  />
                )}

                {engine &&
                  !waitingForPage &&
                  !recording &&
                  !choosing &&
                  pages === 'ready' && (
                    <span className="sr-only">Offline ready</span>
                  )}

                {engine && choosing && (
                  <label className="relative cursor-pointer rounded-lg border border-green-900 py-3 text-center font-semibold focus-within:outline-2">
                    Import audio
                    <input
                      type="file"
                      accept="audio/*"
                      className="absolute inset-0 w-full cursor-pointer opacity-0"
                      onChange={(e) => {
                        const file = e.target.files?.[0]

                        if (file) void review(file)

                        e.target.value = ''
                      }}
                    />
                  </label>
                )}

                {engine && choosing && (
                  <small className="text-center">
                    Audio stays in this browser. Delete takes in Compare.
                  </small>
                )}

                {!engine && !busy && (
                  <div className="grid gap-3">
                    <strong>On-device recognition · Hafs</strong>

                    <span>
                      Download Tilawa and its runtime once (about 70 MB). Audio
                      stays on this device.
                    </span>

                    <button type="button" className={primary} onClick={prepare}>
                      Prepare offline
                    </button>
                  </div>
                )}
              </fieldset>
            )}
          </section>
        )}
      </div>
    </main>
  )
}
