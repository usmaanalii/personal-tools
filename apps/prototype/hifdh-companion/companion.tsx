import type { WordReference } from '../src/features/mushaf/mushaf-source'
import type { PositionCandidate, PositionEvent } from '@tilawa/core'
import { SessionReview } from './review'
import { Delay, useHintPreferences } from './delay'
import { Practice } from './practice'
import { useCallback, useEffect, useRef, useState } from 'react'
import { prepareMicrophone } from '@tilawa/core/web'
import { useEngine } from '../src/features/recitation/engine'
import { usePreparedPages } from '../src/features/recitation/prepared-pages'
import {
  getProgress,
  initialProgress,
  type Plan,
  type Progress,
} from '../src/features/recitation/recall'
import {
  MushafPage,
  type MushafPageProps,
} from '../src/features/mushaf/mushaf-page'
import { ReadingPage } from '../src/features/mushaf/reading-page'
import { Icon } from '@scratch-pages/ui'
import { useSelection } from '../src/features/recitation/selection'
import {
  PrototypeTitleRow,
  PrototypeToolbarSlot,
} from '../src/app/prototype-layout'
import { PrototypeLogo } from '../src/app/prototype-logo'
import { prototypeShellClassName } from '../src/app/prototype-shell'

const speechThresholdDb = -48
const foregroundRiseDb = 7
const peakDecayDbPerSecond = 2
const minimumConfidence = 0.7

function needsMoreEvidence({ confidence, support }: PositionCandidate) {
  return (
    confidence < minimumConfidence &&
    !!support &&
    support.matched * 2 < support.covered
  )
}

function focusReview(heading: HTMLHeadingElement | null) {
  heading?.focus()
}

type ReadingPosition = Progress & {
  readonly recovery?: {
    readonly through: number
    readonly remaining: 0 | 1 | 2
    readonly opening?: {
      readonly start: WordReference
      readonly matchedEnd?: Progress
    }
    readonly needsConfirmation?: boolean
  }
}

function getReadingPosition(
  plan: Plan,
  previous: ReadingPosition,
  event: PositionEvent,
  next: Progress,
): ReadingPosition {
  const { recovery, ...confirmed } = previous
  const match = event.observed[0]

  if (!next.current || !match || event.hold) return confirmed

  const position = plan.words[previous.through]
  const aayah = `${match.word.surah}:${match.word.ayah}:`
  const expected = plan.words[previous.through + 1]
  const expectedAayah = expected?.startsWith(aayah)
  const strong = match.confidence >= minimumConfidence
  const {
    support,
    span: { start },
  } = match
  const needsConfirmation = needsMoreEvidence(match)
  const spanStart: WordReference = `${start.surah}:${start.ayah}:${start.word}`
  const endsOpening =
    previous.through === -1 &&
    expectedAayah &&
    !plan.words[next.through + 1]?.startsWith(aayah)

  if (event.state === 'acquiring' && endsOpening && strong)
    return {
      ...confirmed,
      recovery: {
        through: next.through,
        remaining: 2,
        opening: { start: spanStart },
      },
    }

  if (event.state !== 'locked') return confirmed

  if (next.through < previous.through && !position?.startsWith(aayah))
    return confirmed

  if (next.through <= previous.through)
    return needsConfirmation ? confirmed : next

  const startsHere = expected === spanStart
  const gap = next.current !== expected
  const complete = support && support.matched === support.length

  if (!gap && complete) return next
  if (expectedAayah && strong && (!gap || startsHere)) return next

  if (
    recovery &&
    (!recovery.opening || recovery.opening.start === spanStart) &&
    next.through === recovery.through + 1 &&
    (recovery.remaining > 0 || position?.startsWith(aayah))
  ) {
    const update = event.previousWordSupport
    const prior = getProgress(plan, initialProgress, update?.word)
    const revised = update && prior.through === recovery.through
    const verified =
      revised && update.support.matched * 2 >= update.support.length

    if (
      recovery.remaining > 0 &&
      (revised || recovery.needsConfirmation) &&
      !verified
    )
      return confirmed

    if (recovery.remaining === 2)
      return {
        ...(recovery.opening?.matchedEnd ?? confirmed),
        recovery: {
          ...recovery,
          through: next.through,
          remaining: 1,
          needsConfirmation,
        },
      }

    if (needsConfirmation) return verified ? prior : confirmed

    return { ...next, recovery: { through: next.through, remaining: 0 } }
  }

  if (!expectedAayah) return confirmed

  if (
    complete &&
    endsOpening &&
    spanStart.startsWith(aayah) &&
    start.word < match.word.word
  )
    return {
      ...confirmed,
      recovery: {
        through: next.through,
        remaining: 2,
        opening: { start: spanStart, matchedEnd: next },
      },
    }

  return {
    ...confirmed,
    recovery: {
      through: next.through,
      remaining: gap && !strong ? 2 : 1,
      needsConfirmation,
    },
  }
}

export default function Companion() {
  const { engine, busy, error, setError, prepare } = useEngine()
  const [phase, setPhase] = useState<
    'ready' | 'starting' | 'listening' | 'review'
  >('ready')
  const active = phase !== 'ready'
  const [controlsOpen, setControlsOpen] = useState(false)
  const reading = phase === 'listening' && !error
  const hideBars = reading && !controlsOpen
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
  const { autoPractice, enabled, seconds, changePreferences } =
    useHintPreferences()
  const [{ progress, hints, pending }, setSession] = useState<{
    readonly pending?: 'waiting' | 'ready' | undefined
    readonly progress: ReadingPosition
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
  const lastSpeech = useRef(0)
  const microphone = useRef<MediaStream | null>(null)
  const [practising, setPractising] = useState(false)
  const latest = hints.at(-1)
  const verse = latest?.slice(0, latest.lastIndexOf(':'))
  const [editing, setEditing] = useState(false)
  const [hidden, setHidden] = useState(document.visibilityState === 'hidden')

  useEffect(() => () => stop.current(), [])

  useEffect(() => {
    const update = () => setHidden(document.visibilityState === 'hidden')

    document.addEventListener('visibilitychange', update)

    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  function togglePractice(open: boolean) {
    if (open) setSession((previous) => ({ ...previous, pending: undefined }))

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
    setControlsOpen(false)
    setError('')

    try {
      const from = plan.verses[0]
      const to = plan.verses.at(-1)

      if (!from || !to) throw new Error('No aayaat selected')

      const session = engine.startMemorization({ from, to })
      stop.current = () => session.dispose()
      const prepared = prepareMicrophone()

      const unsubscribe = session.subscribe((event) => {
        if (event.type !== 'position') return
        if (
          microphone.current?.getAudioTracks().some((track) => !track.enabled)
        )
          return

        const match = event.observed[0]
        const next = getProgress(plan, initialProgress, match?.word)
        const acquiringOpening =
          event.state === 'acquiring' &&
          match?.word.surah === from.surah &&
          match.word.ayah === from.ayah &&
          match.confidence >= minimumConfidence

        if (
          (event.state === 'locked' || acquiringOpening) &&
          !event.hold &&
          next.current &&
          match &&
          !needsMoreEvidence(match)
        )
          lastSpeech.current = Date.now()

        setSession((previous) => {
          if (previous.pending === 'ready') return previous

          const progress = getReadingPosition(
            plan,
            previous.progress,
            event,
            next,
          )
          const hint = previous.hints.at(-1)
          if (!previous.pending || !hint || !progress.current || progress.hint)
            return { ...previous, progress }

          const prefix = hint.slice(0, hint.lastIndexOf(':') + 1)
          const finished = !plan.words[progress.through + 1]?.startsWith(prefix)

          return {
            ...previous,
            progress,
            pending: finished ? 'ready' : 'waiting',
          }
        })
      })

      stop.current = () => {
        stop.current = () => {}
        unsubscribe()
        microphone.current = null
        session.dispose()
        prepared.release()
      }

      let peakDb = -Infinity
      let lastLevelTime = Date.now()

      await engine.listen(session, {
        prepared,
        onLevel: (db) => {
          const now = Date.now()
          const elapsed = (now - lastLevelTime) / 1000
          const recentPeak = peakDb - elapsed * peakDecayDbPerSecond

          if (db > Math.max(speechThresholdDb, recentPeak + foregroundRiseDb))
            lastSpeech.current = now

          peakDb = Math.max(recentPeak, db)
          lastLevelTime = now
        },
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

      const { recovery, ...confirmed } = previous.progress
      const next = getProgress(plan, confirmed, 'hint')

      if (!next.hint) return previous

      const otherHints = previous.hints.filter((ref) => ref !== next.hint)

      return {
        progress: next,
        hints: [...otherHints, next.hint],
        pending: autoPractice ? 'waiting' : undefined,
      }
    })
  }, [progress.through, progress.hint, plan, autoPractice])

  const canHint =
    pending !== 'ready' &&
    !practising &&
    !error &&
    phase === 'listening' &&
    loaded === number &&
    progress.through + 1 < plan.words.length

  useEffect(() => {
    if (hidden || !enabled || editing || !canHint) return

    const delay = seconds * 1000
    let timer = window.setTimeout(checkSilence, delay)

    function checkSilence() {
      const remaining = lastSpeech.current + delay - Date.now()

      if (remaining <= 0) return reveal()

      timer = window.setTimeout(checkSilence, remaining)
    }

    return () => window.clearTimeout(timer)
  }, [hidden, enabled, editing, seconds, canHint, reveal])

  const pageProps: MushafPageProps = {
    number,
    source,
    onPageReady: (page) => setLoaded(page.number),
    recall: {
      ...progress,
      showSurahOpenings: reading,
      visible: new Set(plan.words.slice(0, progress.through + 1)),
    },
  }

  return (
    <main
      className={`${prototypeShellClassName} min-h-dvh bg-ui-surface font-ui-body text-ui-foreground **:focus-visible:outline-3 **:focus-visible:outline-offset-2 **:focus-visible:outline-ui-focus [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:font-semibold [&_button]:disabled:opacity-60`}
    >
      <div
        data-review={phase === 'review'}
        className={
          reading
            ? 'flex min-h-dvh flex-col portrait:h-dvh [@media(min-height:36rem)]:h-dvh'
            : 'mx-auto flex h-dvh max-w-xl flex-col px-3 pb-[max(12px,env(safe-area-inset-bottom))] [@media(height<36rem)]:data-[review=true]:h-auto'
        }
      >
        <header
          hidden={hideBars}
          className={`border-b border-ui-border py-2 ${reading ? 'fixed inset-x-0 top-0 z-10 mx-auto max-w-2xl bg-ui-surface px-3 pt-[max(8px,env(safe-area-inset-top))]' : ''}`}
        >
          <PrototypeTitleRow links={<PrototypeToolbarSlot />}>
            <h1 className="m-0 flex items-center gap-2 font-ui-heading text-base leading-tight text-green-900">
              <PrototypeLogo name="companion" className="size-9" />

              <span
                className={
                  phase === 'review' ? 'max-sm:sr-only' : 'max-[24rem]:sr-only'
                }
              >
                Hifdh
                <br />
                Companion
              </span>
            </h1>

            {active ? (
              <h2
                ref={phase === 'review' ? focusReview : undefined}
                tabIndex={-1}
                className="m-0 grid min-w-0 justify-items-center text-center font-serif text-lg text-green-950"
              >
                {phase === 'review' ? 'Session review' : title}{' '}
                {phase !== 'review' && (
                  <span className="font-ui-body text-sm font-normal">
                    {label}
                  </span>
                )}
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

        {phase === 'review' && (
          <SessionReview
            hints={hints}
            engine={engine}
            number={number}
            source={source}
            pageOf={plan.pageOf}
          />
        )}

        {reading && (
          <ReadingPage
            {...pageProps}
            controlsOpen={controlsOpen}
            setControlsOpen={setControlsOpen}
          />
        )}

        {engine && !choosing && !reading && phase !== 'review' && (
          <div className="flex flex-1 items-center justify-center [container-type:size] [--mushaf-available-height:100cqh] [&>.mushaf-sheet]:max-w-(--mushaf-width-limit)">
            <MushafPage {...pageProps} />
          </div>
        )}

        {!choosing && (
          <div
            hidden={hideBars}
            className={`mt-auto gap-3 border-t border-ui-border py-3 not-[[hidden]]:grid ${phase === 'review' ? 'grid-cols-2' : ''} ${reading ? 'fixed inset-x-0 bottom-0 z-10 mx-auto max-w-2xl bg-ui-surface px-3 pb-[max(12px,env(safe-area-inset-bottom))]' : ''}`}
          >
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
                    autoStart={
                      pending === 'ready' && !editing && !hidden && !error
                    }
                    engine={engine}
                    microphone={microphone}
                    verse={verse}
                    assisted={new Set(hints)}
                    label={`aayah ${verse.split(':')[1]}`}
                    onPractice={togglePractice}
                  />
                )}

                <Delay
                  autoPractice={autoPractice}
                  togglePractice={() => {
                    changePreferences({ autoPractice: !autoPractice })
                    setSession((previous) => ({
                      ...previous,
                      pending: undefined,
                    }))
                  }}
                  enabled={enabled}
                  toggle={() => changePreferences({ enabled: !enabled })}
                  seconds={seconds}
                  change={(seconds) => changePreferences({ seconds })}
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
