import type { WordReference } from '../src/features/mushaf/mushaf-source'
import type { PositionCandidate, PositionEvent } from '@tilawa/core'
import { useHistory } from './history'
import { Report, HistoryList } from './report'
import { Timer, QuickUndo } from './listening'
import { chapters, getAayahs } from '../src/features/recitation/reference'
import {
  elapsed,
  finishRead,
  pagePlan,
  startClock,
  switchClock,
  type Boundaries,
} from './recitations'
import { SessionReview } from './review'
import { Delay, useHintPreferences } from './delay'
import { Practice } from './practice'
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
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
import { Icon, IconButton } from '@scratch-pages/ui'
import { useSelection } from '../src/features/recitation/selection'
import {
  usePrototypeSession,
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

type Session = {
  readonly pending?: 'waiting' | 'ready' | undefined
  readonly progress: ReadingPosition
  readonly hints: readonly WordReference[]
  readonly notice?:
    | {
        readonly word: WordReference
        readonly removedAt?: number
        readonly restorePractice?: boolean
      }
    | undefined
  readonly boundaries: Boundaries
  readonly heard: ReadonlySet<string>
  readonly clock: ReturnType<typeof startClock>
}
function initialSession(now: number): Session {
  return {
    progress: initialProgress,
    hints: [],
    clock: startClock(now),
    boundaries: {},
    heard: new Set(),
  }
}

function track(
  session: Session,
  plan: Plan,
  progress: ReadingPosition,
  now: number,
): Session {
  const next = { ...session, progress }
  const ref = plan.words[progress.through]
  if (!ref) return next
  const [s, a] = ref.split(':')
  const key = `${s}:${a}`
  const surah = Number(s)
  const spoken = progress.current === ref && !progress.hint
  // Resume speech dismisses the action while keeping the mark available.
  if (
    spoken &&
    (session.progress.hint || progress.through !== session.progress.through)
  )
    next.notice = undefined
  if (spoken && !session.heard.has(key))
    next.heard = new Set(session.heard).add(key)

  // A selection can start partway through a surah. Split the timer at its
  // end even if it won't qualify for a full-read comparison.
  if (
    !plan.words[progress.through + 1]?.startsWith(`${s}:`) &&
    !session.boundaries[surah]?.complete
  ) {
    const verses = getAayahs(surah)
    const complete =
      spoken &&
      Number(a) === verses.length &&
      verses.every(([, ayah]) => next.heard.has(`${s}:${ayah}`))
    next.boundaries = {
      ...session.boundaries,
      [surah]: { at: elapsed(session.clock, now), complete },
    }
  }
  return next
}

export default function Companion() {
  const account = usePrototypeSession()
  const owner =
    account?.status === 'authenticated' ? account.identity.id : undefined
  return <Recorder key={owner ?? 'guest'} owner={owner} />
}

function Recorder({ owner }: { readonly owner: string | undefined }) {
  const history = useHistory(owner)
  const [savedId, setSavedId] = useState<string>()
  const [lastDeletedId, setLastDeletedId] = useState<string>()
  const [selectedPage, setSelectedPage] = useState<number>()
  const [browsing, setBrowsing] = useState(false)
  const [exercise, setExercise] = useState<{
    plan: Plan
    round: number
    total: number
  }>()
  const [pausedPage, setPausedPage] = useState<number>()
  const paused = pausedPage !== undefined
  const { engine, busy, error, setError, prepare } = useEngine()
  const [phase, setPhase] = useState<
    'ready' | 'starting' | 'listening' | 'review' | 'summary' | 'history'
  >('ready')
  const active = phase !== 'ready'
  const [controlsOpen, setControlsOpen] = useState(false)
  const reading = phase === 'listening' && !error
  const hideBars = reading && !controlsOpen && !paused
  const reviewing = phase === 'review'
  const readingArea = useRef<HTMLDivElement>(null)
  const {
    choosing,
    setChoosing,
    selector,
    plan: selection,
    page,
    last,
    title: selectionTitle,
    source,
    valid,
  } = useSelection(active || !!busy)
  const plan = exercise?.plan ?? selection
  const title = exercise
    ? chapters[(plan.verses[0]?.surah ?? 1) - 1]
    : selectionTitle
  const sessions = useMemo(
    () =>
      history.sessions
        .filter((item) => item.edition === source.edition)
        .sort((a, b) => Date.parse(b.ended_at) - Date.parse(a.ended_at)),
    [history.sessions, source.edition],
  )
  const deleted = useMemo(
    () =>
      history.deleted
        .filter((item) => item.edition === source.edition)
        .sort(
          (a, b) =>
            Date.parse(b.deleted_at ?? '') - Date.parse(a.deleted_at ?? ''),
        ),
    [history.deleted, source.edition],
  )
  const saved = sessions.find((item) => item.id === savedId)
  const { autoPractice, enabled, seconds, changePreferences } =
    useHintPreferences()
  const [{ progress, hints, pending, clock, notice, boundaries }, setSession] =
    useState(() => initialSession(0))
  const [loaded, setLoaded] = useState<number>()
  const position = plan.words[Math.max(0, progress.through)]
  const livePage = position ? plan.pageOf(position) : 1
  const number = pausedPage ?? livePage
  const firstPage = plan.words[0] ? plan.pageOf(plan.words[0]) : livePage
  const canBrowse = paused && livePage > firstPage
  const hasPageMarks =
    paused && hints.some((ref) => plan.pageOf(ref) === number)

  function browsePage(destination: number | undefined) {
    if (
      !canBrowse ||
      !destination ||
      destination < firstPage ||
      destination > livePage
    )
      return
    setPausedPage(destination)
    setSession((prev) => ({ ...prev, notice: undefined }))
  }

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

  function mute(muted: boolean) {
    const now = Date.now()
    setSession((prev) => ({
      ...prev,
      clock: switchClock(prev.clock, !muted, now),
    }))
    microphone.current?.getAudioTracks().forEach((track) => {
      track.enabled = !muted
    })
    lastSpeech.current = now
  }

  function togglePractice(open: boolean) {
    if (open) setSession((previous) => ({ ...previous, pending: undefined }))

    mute(open)
    setPractising(open)
  }

  function reset() {
    setLoaded(undefined)
    setSession(initialSession(0))
    setPausedPage(undefined)
    setSavedId(undefined)
    setLastDeletedId(undefined)
    setSelectedPage(undefined)
    setExercise(undefined)
    setBrowsing(false)
    setPhase('ready')
  }

  function finish() {
    stop.current()
    setError('')
    setPausedPage(undefined)
    if (exercise) {
      if (exercise.round < exercise.total && !paused && !error) {
        setExercise({ ...exercise, round: exercise.round + 1 })
        void start(exercise.plan)
      } else {
        setExercise(undefined)
        setPhase('summary')
      }
      return
    }
    const saved = finishRead(
      plan,
      source.edition,
      progress.through,
      hints,
      boundaries,
      clock,
      Date.now(),
    )
    history.save(saved)
    setSavedId(saved.id)
    setPhase(saved.reads.some((r) => r.complete) ? 'summary' : 'review')
  }

  function toggleMark(word: WordReference) {
    setSession((prev) => {
      const index = prev.hints.indexOf(word)
      if (index < 0) {
        const prior = prev.notice
        if (prior?.word !== word || prior.removedAt === undefined) return prev
        const hints = [...prev.hints]
        hints.splice(prior.removedAt, 0, word)
        return {
          ...prev,
          notice: { word },
          hints,
          pending:
            autoPractice && prior.restorePractice ? 'waiting' : prev.pending,
        }
      }

      const remaining = prev.hints.filter((ref) => ref !== word)
      const prefix = word.slice(0, word.lastIndexOf(':') + 1)
      const cancelPractice =
        index === prev.hints.length - 1 && !remaining.at(-1)?.startsWith(prefix)
      return {
        ...prev,
        notice: {
          word,
          removedAt: index,
          restorePractice: cancelPractice && !!prev.pending,
        },
        hints: remaining,
        pending: cancelPractice ? undefined : prev.pending,
      }
    })
  }

  async function start(plan: Plan = selection) {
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

        const now = Date.now()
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
          const tracked = track(previous, plan, progress, now)
          const hint = previous.hints.at(-1)
          if (!previous.pending || !hint || !progress.current || progress.hint)
            return tracked

          const prefix = hint.slice(0, hint.lastIndexOf(':') + 1)
          const finished = !plan.words[progress.through + 1]?.startsWith(prefix)

          return {
            ...tracked,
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
          if (
            microphone.current?.getAudioTracks().some((track) => !track.enabled)
          )
            return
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

          mute(true)
          stop.current()
          setError(
            'Tracking stopped. Finish to review your hints and try again.',
          )
        },
      })

      const stream = await prepared.stream

      if (session.state === 'disposed') return

      microphone.current = stream
      setSession(initialSession(Date.now()))
      setPhase('listening')
    } catch {
      stop.current()
      reset()
      setError(
        'Could not start listening. Allow microphone access and try again.',
      )
    }
  }

  const reveal = useCallback(() => {
    const now = Date.now()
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
        ...track(previous, plan, next, now),
        notice: { word: next.hint },
        hints: [...otherHints, next.hint],
        pending: autoPractice ? 'waiting' : undefined,
      }
    })
  }, [progress.through, progress.hint, plan, autoPractice])

  const canHint =
    !paused &&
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

  // Follow the current line when the full-size print needs to scroll.
  useLayoutEffect(() => {
    const area = readingArea.current
    if (!reading || paused || !area || loaded !== number) return
    if (!progress.current && !progress.hint) return

    const selector = progress.hint ? '[data-hint=true]' : '[aria-current=true]'
    const line = area.querySelector(selector)?.parentElement
    if (!line) return

    const followLine = () => line.scrollIntoView({ block: 'nearest' })

    followLine()
    window.addEventListener('resize', followLine)
    return () => window.removeEventListener('resize', followLine)
  }, [number, loaded, progress.current, progress.hint, reading, paused])

  const pageProps: MushafPageProps = {
    number,
    source,
    onPageReady: (page) => setLoaded(page.number),
    recall: {
      ...progress,
      hint:
        progress.hint && hints.includes(progress.hint)
          ? progress.hint
          : undefined,
      showSurahOpenings: reading,
      visible: new Set(plan.words.slice(0, progress.through + 1)),
    },
  }

  function renderHeader(summary?: ReactNode) {
    return (
      <header
        aria-hidden={hideBars}
        data-active={active}
        className={`border-b border-ui-border data-[active=false]:py-2 aria-[hidden=true]:invisible ${reading ? 'mx-auto w-full max-w-2xl px-3 pt-[max(4px,env(safe-area-inset-top))] pb-1' : ''}`}
      >
        <PrototypeTitleRow links={<PrototypeToolbarSlot />}>
          <h1 className="m-0 flex items-center gap-2 font-ui-heading text-base leading-tight text-green-900">
            <PrototypeLogo
              name="companion"
              className={active ? 'size-8' : 'size-9'}
            />

            <span className={active ? 'max-sm:sr-only' : 'max-[24rem]:sr-only'}>
              Hifdh
              <br />
              Companion
            </span>
          </h1>

          {reviewing ? (
            <>
              <h2 className="sr-only" ref={focusReview} tabIndex={-1}>
                Session review
              </h2>

              {summary}
            </>
          ) : active ? (
            <div className="min-w-0 text-center text-green-950">
              <h2
                aria-label={`${title} ${label}`}
                className="m-0 font-serif text-base leading-tight"
              >
                {title} · {label}
                {exercise && ` · ${exercise.round}/${exercise.total}`}
              </h2>

              {reading && (
                <Timer
                  clock={clock}
                  paused={paused}
                  hasPageMarks={hasPageMarks}
                />
              )}
            </div>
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
    )
  }

  if (phase === 'history' || phase === 'summary') {
    return (
      <main
        className={`${prototypeShellClassName} min-h-dvh bg-ui-surface px-4 pb-6 font-ui-body text-ui-foreground [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:font-semibold [&_button]:disabled:opacity-60`}
      >
        <div className="mx-auto grid max-w-xl gap-3">
          <header className="border-b border-ui-border py-2">
            <PrototypeTitleRow links={<PrototypeToolbarSlot />}>
              <PrototypeLogo
                name="companion"
                className="size-9 max-[23rem]:hidden"
              />

              <h1
                tabIndex={-1}
                ref={focusReview}
                className="m-0 font-ui-heading text-xl"
              >
                {saved ? 'Session review' : 'Hifdh Companion'}
              </h1>

              <button
                type="button"
                onClick={reset}
                className="shrink-0 whitespace-nowrap border-0 bg-transparent px-2 text-green-900"
              >
                Done
              </button>
            </PrototypeTitleRow>
          </header>

          {history.loading && <span role="status">Loading history…</span>}

          {history.warning && (
            <div role="alert">
              {history.warning}{' '}
              <button
                type="button"
                onClick={history.retry}
                className="border-0 bg-transparent underline"
              >
                Retry
              </button>
            </div>
          )}

          {!owner && (
            <span className="text-sm text-stone-600">
              History is saved on this device only.
            </span>
          )}

          {saved ? (
            <>
              <Report
                history={history}
                session={saved}
                onDelete={() => {
                  history.setDeleted(saved.id, true)
                  setLastDeletedId(saved.id)
                  setSavedId(undefined)
                  setSelectedPage(undefined)
                  setBrowsing(true)
                  setPhase('history')
                }}
                sessions={sessions}
                pageOf={selection.pageOf}
                prepared={!!engine}
                review={(page) => {
                  setSelectedPage(page)
                  setPhase('review')
                }}
                practise={(surah, page, total) => {
                  const plan = pagePlan(surah, page, source.edition)
                  if (!plan) return
                  setExercise({ plan, round: 1, total })
                  void start(plan)
                }}
              />

              <button
                type="button"
                className="border border-green-900 bg-transparent px-3 text-green-950"
                onClick={() => {
                  if (browsing) {
                    setSavedId(undefined)
                    setPhase('history')
                  } else {
                    reset()
                    void start()
                  }
                }}
              >
                {browsing ? 'Back to history' : 'Recite again'}
              </button>
            </>
          ) : (
            <HistoryList
              history={history}
              sessions={sessions}
              deleted={deleted}
              lastDeletedId={lastDeletedId}
              open={(item) => {
                setLastDeletedId(undefined)
                setSavedId(item.id)
                setPhase('summary')
              }}
            />
          )}
        </div>
      </main>
    )
  }

  return (
    <main
      className={`${prototypeShellClassName} min-h-dvh bg-ui-surface font-ui-body text-ui-foreground **:focus-visible:outline-3 **:focus-visible:outline-offset-2 **:focus-visible:outline-ui-focus [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:font-semibold [&_button]:disabled:opacity-60`}
    >
      <div
        data-review={reviewing}
        className={
          reading
            ? 'flex h-dvh flex-col'
            : 'mx-auto flex h-dvh max-w-xl flex-col px-3 data-[review=false]:pb-[max(12px,env(safe-area-inset-bottom))] [@media(height<43rem)]:data-[review=true]:h-auto'
        }
      >
        {!reviewing && renderHeader()}

        {selector}

        {busy && <p role="status">{busy}</p>}

        {error && <p role="alert">{error}</p>}

        {reviewing && saved && (
          <SessionReview
            renderHeader={renderHeader}
            hints={saved.hints}
            selectedPage={selectedPage}
            mistakes={saved.mistakes}
            confirm={(ref) =>
              history.save({
                ...saved,
                mistakes: saved.mistakes.includes(ref)
                  ? saved.mistakes.filter((item) => item !== ref)
                  : [...saved.mistakes, ref],
              })
            }
            engine={engine}
            number={number}
            source={source}
            pageOf={plan.pageOf}
          />
        )}

        {reading && (
          <div
            key={number}
            ref={readingArea}
            className="flex flex-1 flex-col overflow-y-auto scroll-py-2 [&>div]:items-start [&>div]:[container-type:normal] [&>div]:[--mushaf-available-height:100dvh]"
          >
            <ReadingPage
              {...pageProps}
              onPageSwipe={canBrowse ? browsePage : undefined}
              highlightedWords={hints}
              renderHighlightedWord={(ref, text, content) => {
                const [surah, aayah, word] = ref.split(':')
                return (
                  <span className="relative rounded-sm bg-amber-200 text-stone-950 underline decoration-amber-800 underline-offset-4">
                    {content}

                    <button
                      type="button"
                      aria-label={`Remove mark · ${chapters[Number(surah) - 1]} · aayah ${aayah}, word ${word} · ${text}`}
                      lang="en"
                      className="pointer-events-auto absolute top-1/2 left-1/2 h-11 w-full min-w-11 -translate-x-1/2 -translate-y-1/2 border-0 bg-transparent p-0"
                      onClick={() => toggleMark(ref)}
                    />
                  </span>
                )
              }}
              controlsOpen={controlsOpen}
              setControlsOpen={setControlsOpen}
            />
          </div>
        )}

        {engine && !choosing && !reading && !reviewing && (
          <div className="flex flex-1 items-center justify-center [container-type:size] [--mushaf-available-height:100cqh] [&>.mushaf-sheet]:max-w-(--mushaf-width-limit)">
            <MushafPage {...pageProps} />
          </div>
        )}

        {reading && notice && (
          <QuickUndo
            word={notice.word}
            removed={notice.removedAt !== undefined}
            toggle={() => toggleMark(notice.word)}
          />
        )}

        {!choosing && (
          <div
            aria-hidden={hideBars}
            data-review={reviewing}
            className={`mt-auto grid gap-2 border-t border-ui-border aria-[hidden=true]:invisible data-[review=true]:grid-flow-col data-[review=true]:auto-cols-auto ${reading ? 'mx-auto w-full max-w-2xl px-3' : ''} ${active ? 'pt-1 pb-[max(4px,env(safe-area-inset-bottom))]' : 'py-3'}`}
          >
            {reviewing && (
              <>
                <button
                  type="button"
                  className="border-0 bg-green-900 px-2 text-white"
                  onClick={() => setPhase('summary')}
                >
                  Summary
                </button>

                {!browsing && (
                  <button
                    type="button"
                    onClick={() => {
                      reset()
                      void start()
                    }}
                    className="border border-green-900 bg-transparent px-2 py-2 text-green-950"
                  >
                    Recite again
                  </button>
                )}

                <button
                  type="button"
                  onClick={reset}
                  className="border border-green-900 bg-transparent px-2 py-2 text-green-950"
                >
                  Done
                </button>
              </>
            )}

            {!active && (
              <button
                type="button"
                className="flex items-center justify-center gap-2 border-0 bg-transparent text-green-900"
                onClick={() => {
                  setBrowsing(true)
                  setPhase('history')
                }}
              >
                <Icon name="history" />
                History &amp; flags
                {history.warning && (
                  <span className="text-amber-900"> · Sync issue</span>
                )}
              </button>
            )}

            {!engine && !busy && !reviewing && (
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

            {engine && !reviewing && (
              <div className="flex flex-wrap items-center gap-1 max-[26rem]:[&_button]:px-2 max-[26rem]:[&_button]:text-sm max-[26rem]:[&_button_span]:hidden">
                {phase === 'starting' && !error && (
                  <span
                    role="status"
                    className="flex grow items-center gap-1 text-sm"
                  >
                    <span className="size-2 rounded-full bg-green-700" />

                    <span className={verse ? 'max-sm:sr-only' : undefined}>
                      Starting…
                    </span>
                  </span>
                )}

                {reading && (
                  <button
                    type="button"
                    onClick={() => {
                      mute(!paused)
                      setPausedPage(paused ? undefined : livePage)
                      setControlsOpen(true)
                    }}
                    className="flex grow items-center justify-center gap-1 border-0 bg-green-900 px-2 text-base text-white"
                  >
                    <span>
                      <Icon name={paused ? 'play' : 'pause'} />
                    </span>

                    {paused ? 'Resume' : 'Pause'}
                  </button>
                )}

                {phase === 'listening' && verse && !paused && !error && (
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

                {canBrowse ? (
                  <>
                    <IconButton
                      icon="previous"
                      label="Next recited page"
                      disabled={number === livePage}
                      onClick={() => browsePage(number + 1)}
                    />

                    <IconButton
                      icon="next"
                      label="Previous recited page"
                      disabled={number === firstPage}
                      onClick={() => browsePage(number - 1)}
                    />
                  </>
                ) : (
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
                )}

                {phase === 'listening' && !canBrowse && (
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
                    onClick={finish}
                    className="grow border border-green-900 bg-transparent px-3 py-2 text-base text-green-950"
                  >
                    {exercise &&
                    exercise.round < exercise.total &&
                    !paused &&
                    !error
                      ? 'Next repetition'
                      : 'Finish'}
                  </button>
                )}

                {!active && pages === 'ready' && loaded === number && (
                  <button
                    type="button"
                    onClick={() => void start()}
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
