import type { WordReference } from '../src/features/mushaf/mushaf-source'
import { SessionReview } from './review'
import { Delay } from './delay'
import { Practice } from './practice'
import { useCallback, useEffect, useRef, useState } from 'react'
import { prepareMicrophone } from '@tilawa/core/web'
import { useEngine } from '../src/features/recitation/engine'
import { usePreparedPages } from '../src/features/recitation/prepared-pages'
import {
  getObservation,
  getProgress,
  initialProgress,
} from '../src/features/recitation/recall'
import { MushafPage } from '../src/features/mushaf/mushaf-page'
import { Icon } from '@scratch-pages/ui'
import { useSelection } from '../src/features/recitation/selection'
import {
  PrototypeTitleRow,
  PrototypeToolbarSlot,
} from '../src/app/prototype-layout'
import { PrototypeLogo } from '../src/app/prototype-logo'
import { prototypeShellClassName } from '../src/app/prototype-shell'

export default function Companion() {
  const { engine, busy, error, setError, prepare } = useEngine()
  const [phase, setPhase] = useState<
    'ready' | 'starting' | 'listening' | 'review'
  >('ready')
  const active = phase !== 'ready'
  const {
    choosing,
    setChoosing,
    selector,
    plan,
    page,
    last,
    title,
    source,
    valid,
  } = useSelection(active || !!busy)
  const [{ progress, hints }, setSession] = useState<{
    readonly progress: typeof initialProgress
    readonly hints: readonly WordReference[]
  }>({ progress: initialProgress, hints: [] })
  const [loaded, setLoaded] = useState<number>()
  const position = plan.words[Math.max(0, progress.through)]
  const number = position ? plan.pageOf(position) : 1
  const label =
    !active && page && last > number
      ? `Pages ${number}–${last}`
      : `Page ${number}`
  const pages = usePreparedPages(source, engine && !choosing ? plan : null)
  const stop = useRef(() => {})
  const microphone = useRef<MediaStream | null>(null)
  const [practising, setPractising] = useState(false)
  const latest = hints.at(-1)
  const verse = latest?.slice(0, latest.lastIndexOf(':'))
  const [seconds, change] = useState(5)
  const [editing, setEditing] = useState(false)
  const [enabled, setEnabled] = useState(true)
  const [hidden, setHidden] = useState(document.visibilityState === 'hidden')

  useEffect(() => () => stop.current(), [])

  useEffect(() => {
    const update = () => setHidden(document.visibilityState === 'hidden')

    document.addEventListener('visibilitychange', update)

    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  function togglePractice(open: boolean) {
    microphone.current?.getAudioTracks().forEach((track) => {
      track.enabled = !open
    })
    setPractising(open)
  }

  function reset() {
    setLoaded(undefined)
    setSession({ progress: initialProgress, hints: [] })
    setPhase('ready')
  }

  async function start() {
    if (!engine) return

    setPhase('starting')
    setError('')

    try {
      const session = plan.passage
        ? engine.startMemorization(plan.passage)
        : engine.startFreeRecitation()
      stop.current = () => session.dispose()
      const prepared = prepareMicrophone()

      const unsubscribe = session.subscribe((event) => {
        if (event.type !== 'position') return
        if (
          microphone.current?.getAudioTracks().some((track) => !track.enabled)
        )
          return

        const word = getObservation(event)

        setSession((previous) => ({
          ...previous,
          progress: getProgress(plan, previous.progress, word),
        }))
      })

      stop.current = () => {
        stop.current = () => {}
        unsubscribe()
        microphone.current = null
        session.dispose()
        prepared.release()
      }

      await engine.listen(session, {
        prepared,
        onError: () => {
          if (session.state === 'disposed') return

          stop.current()
          setError(
            'Tracking stopped. Finish to review your hints and try again.',
          )
        },
      })

      const stream = await prepared.stream

      if (session.state === 'disposed') return

      microphone.current = stream
      setPhase('listening')
    } catch {
      stop.current()
      setPhase('ready')
      setError(
        'Could not start listening. Allow microphone access and try again.',
      )
    }
  }

  const reveal = useCallback(() => {
    setSession((previous) => {
      if (
        previous.progress.through !== progress.through ||
        previous.progress.hint !== progress.hint
      )
        return previous

      const next = getProgress(plan, previous.progress, 'hint')

      return next.hint
        ? { progress: next, hints: [...previous.hints, next.hint] }
        : previous
    })
  }, [progress.through, progress.hint, plan])

  const canHint =
    !practising &&
    !error &&
    phase === 'listening' &&
    loaded === number &&
    progress.through + 1 < plan.words.length

  useEffect(() => {
    if (hidden || !enabled || editing || !canHint) return

    const timer = window.setTimeout(reveal, seconds * 1000)

    return () => window.clearTimeout(timer)
  }, [hidden, enabled, editing, seconds, canHint, reveal])

  return (
    <main
      className={`${prototypeShellClassName} min-h-dvh bg-ui-surface px-3 font-ui-body text-ui-foreground **:focus-visible:outline-3 **:focus-visible:outline-offset-2 **:focus-visible:outline-ui-focus [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:font-semibold [&_button]:disabled:opacity-60`}
    >
      <div className="mx-auto flex h-dvh max-w-xl flex-col pb-[max(12px,env(safe-area-inset-bottom))]">
        <header className="border-b border-ui-border py-2">
          <PrototypeTitleRow links={<PrototypeToolbarSlot />}>
            <h1 className="m-0 flex items-center gap-2 font-ui-heading text-base leading-tight text-green-900">
              <PrototypeLogo name="companion" className="size-9" />

              <span className="max-[24rem]:sr-only">
                Hifdh
                <br />
                Companion
              </span>
            </h1>

            {active ? (
              <h2 className="m-0 grid min-w-0 justify-items-center text-center font-serif text-lg text-green-950">
                {title}{' '}
                <span className="font-ui-body text-sm font-normal">
                  {label}
                </span>
              </h2>
            ) : (
              <button
                type="button"
                disabled={!!busy || !valid}
                aria-expanded={choosing}
                onClick={() => {
                  setLoaded(undefined)
                  setChoosing(!choosing)
                }}
                className="grid min-w-0 justify-items-center border-0 bg-transparent text-inherit"
              >
                <span className="flex items-center gap-1 font-serif text-lg">
                  {title}

                  <span className="rotate-90">
                    <Icon name="next" />
                  </span>
                </span>

                <span className="text-sm font-normal">{label}</span>
              </button>
            )}
          </PrototypeTitleRow>
        </header>

        {selector}

        {busy && <p role="status">{busy}</p>}

        {error && <p role="alert">{error}</p>}

        {phase === 'review' && <SessionReview hints={hints} />}

        {engine && !choosing && phase !== 'review' && (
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

        {!choosing && (
          <div className="mt-auto grid gap-3 border-t border-ui-border py-3">
            {phase === 'review' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    reset()
                    void start()
                  }}
                  className="border-0 bg-green-900 px-4 py-3 text-lg text-white"
                >
                  Recite again
                </button>

                <button
                  type="button"
                  onClick={reset}
                  className="border border-green-900 bg-transparent px-4 py-3 text-lg text-green-950"
                >
                  Done
                </button>
              </>
            )}

            {!engine && !busy && (
              <>
                <strong>Recite from memory</strong>

                <span>
                  Download Tilawa once (about 70 MB). Your voice stays on this
                  device.
                </span>

                <button
                  type="button"
                  onClick={prepare}
                  className="border-0 bg-green-900 px-4 py-3 text-base text-white"
                >
                  Prepare offline
                </button>
              </>
            )}

            {pages === 'preparing' && <p role="status">Preparing pages…</p>}

            {pages === 'failed' && (
              <p role="alert">Reconnect and reselect the passage to retry.</p>
            )}

            {engine && phase !== 'review' && (
              <div className="flex items-center gap-2">
                {active && !error && (
                  <span
                    role="status"
                    className="flex grow items-center gap-1 text-sm"
                  >
                    <span className="size-2 rounded-full bg-green-700" />

                    <span className={verse ? 'max-sm:sr-only' : undefined}>
                      {phase === 'starting' ? 'Starting…' : 'Listening'}
                    </span>
                  </span>
                )}

                {phase === 'listening' && verse && (
                  <Practice
                    verse={verse}
                    assisted={new Set(hints)}
                    label={`aayah ${verse.split(':')[1]}`}
                    onPractice={togglePractice}
                  />
                )}

                <Delay
                  enabled={enabled}
                  toggle={() => setEnabled(!enabled)}
                  seconds={seconds}
                  change={change}
                  open={editing}
                  setOpen={setEditing}
                />

                {phase === 'listening' && (
                  <button
                    type="button"
                    disabled={!canHint}
                    onClick={reveal}
                    className="flex items-center justify-center gap-1 border border-ui-border bg-transparent px-2 text-base text-inherit"
                  >
                    <span className="max-[23rem]:hidden">
                      <Icon name="read" />
                    </span>
                    Hint
                  </button>
                )}

                {phase === 'listening' && (
                  <button
                    type="button"
                    onClick={() => {
                      stop.current()
                      setError('')
                      setPhase('review')
                    }}
                    className="grow border-0 bg-green-900 px-3 py-3 text-base text-white"
                  >
                    Finish
                  </button>
                )}

                {!active && pages === 'ready' && loaded === number && (
                  <button
                    type="button"
                    onClick={start}
                    className="grow border-0 bg-green-900 px-4 py-3 text-base text-white"
                  >
                    Start reciting
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
