import { useEffect, useRef, useState } from 'react'
import { useFilePaste } from '@prototype/src/components/use-file-paste'
import { PrototypePageMenu } from '@prototype/src/app/prototype-layout'
import { PrototypeLogo } from '@prototype/src/app/prototype-logo'
import { prototypeShellClassName } from '@prototype/src/app/prototype-shell'
import dusk from '@prototype/src/features/recitation/dusk.svg'
import { type Quote, source } from './download'
import { recognition } from './recognition'
import type { Passage } from './matcher'
import { button, field, primary, Editor, Review } from './review'

type Job = 'Checking size' | 'Downloading' | 'Analysing' | 'Removing'
type Item = Passage & { id: string; manual?: boolean }

const pasteError =
  'Could not paste this clip. Copy one M4A file or use Choose M4A.'

function isM4A(file: File) {
  if (!file.name)
    return file.type === 'audio/mp4' || file.type === 'audio/x-m4a'

  return /\.m4a$/i.test(file.name)
}

export function Trial({
  service = recognition,
}: {
  readonly service?: typeof recognition
}) {
  const [file, setFile] = useState<File>()
  const [url, setUrl] = useState('')
  const audio = useRef<HTMLAudioElement>(null)
  const [duration, setDuration] = useState(0)
  const [ready, setReady] = useState(false)
  const [quote, setQuote] = useState<Quote>()
  const [job, setJob] = useState<Job>()
  const [progress, setProgress] = useState(0)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [editor, setEditor] = useState<Item | 'new'>()
  const [restart, setRestart] = useState(false)
  const active = useRef<{ task: Job; controller: AbortController }>(undefined)
  const selectionDisabled = !!job || !!editor
  const canImport = !file && !selectionDisabled
  const isIPhone = navigator.userAgent.includes('iPhone')

  useEffect(() => {
    if (!file) return
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])

  useEffect(() => {
    let closed = false
    void service
      .installed()
      .then((value) => {
        if (!closed) setReady(value)
      })
      .catch(() => {
        if (!closed) setError('Storage unavailable. Enter passages manually.')
      })
    function interrupt(event?: PageTransitionEvent) {
      if (!active.current) return
      if (event?.persisted && active.current.task === 'Analysing') return

      active.current.controller.abort()
      active.current = undefined
      setJob(undefined)
      setNotice('Interrupted. Original unchanged.')
    }
    function visibility() {
      if (document.hidden && active.current?.task !== 'Analysing') interrupt()
    }
    window.addEventListener('pagehide', interrupt)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      closed = true
      active.current?.controller.abort()
      window.removeEventListener('pagehide', interrupt)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [service])

  useEffect(() => {
    if (job !== 'Analysing' || !navigator.wakeLock) return

    let lock: Promise<WakeLockSentinel | undefined> | undefined

    function release() {
      void lock?.then((sentinel) => sentinel?.release()).catch(() => {})
      lock = undefined
    }

    function update() {
      if (document.hidden) return release()

      lock ??= navigator.wakeLock.request('screen').catch(() => undefined)
    }

    update()
    document.addEventListener('visibilitychange', update)

    return () => {
      document.removeEventListener('visibilitychange', update)
      release()
    }
  }, [job])

  function choose(next?: File) {
    setFile(next)
    setDuration(0)
    setUrl('')
    if (!next) setItems([])
    setEditor(undefined)
    setNotice('')
    setError('')
    setRestart(false)
  }

  useEffect(() => {
    if (url) audio.current?.focus()
  }, [url])

  function openTransferredMemo(
    files: FileList | readonly File[],
    message: string,
  ) {
    const memo = files[0]

    if (files.length !== 1 || !memo?.size || !isM4A(memo)) {
      setError(message)
      return
    }

    choose(memo)
  }

  useFilePaste((files, event) => {
    if (!canImport) return

    event.preventDefault()
    openTransferredMemo(files, pasteError)
  })

  async function run(task: Job) {
    const controller = new AbortController()
    active.current = { task, controller }
    const { signal } = controller
    setError('')
    setNotice('')
    setProgress(0)
    setJob(task)
    setQuote(undefined)
    const report = (value: number) => {
      if (!signal.aborted) setProgress(value)
    }
    try {
      if (task === 'Checking size') {
        const result = await service.checkDownload(signal)
        if (!signal.aborted) setQuote(result)
      } else if (task === 'Downloading' && quote) {
        await service.prepare(quote, signal, report)
        if (!signal.aborted) setReady(true)
      } else if (task === 'Removing') {
        await service.remove()
        setReady(false)
        setNotice('Model removed.')
      } else if (task === 'Analysing' && file) {
        setRestart(true)
        if (!(await service.installed())) {
          setReady(false)
          setError(
            'Download missing. Check its size and choose whether to download again.',
          )
          return
        }
        signal.throwIfAborted()
        const results = await service.analyse(file, signal, report)
        signal.throwIfAborted()
        const edits = items.filter((item) => item.manual)
        const cue = (seconds: number) =>
          Math.min(Math.round(seconds * 10), Math.floor(duration * 10)) / 10
        const suggestions = results
          .map((result) => ({
            ...result,
            id: String(result.start),
            start: cue(result.start),
            end: cue(result.end),
          }))
          .filter((result) => !edits.some((edit) => edit.id === result.id))
        setItems([...edits, ...suggestions].sort((a, b) => a.start - b.start))
        setNotice(results.length ? 'Review suggestions' : 'No confident match')
        setRestart(false)
      }
    } catch (reason) {
      if (signal.aborted) return
      if (
        reason instanceof DOMException &&
        reason.name === 'QuotaExceededError'
      )
        setError('Not enough space. Free storage and try again.')
      else if (task === 'Analysing')
        setError(
          'Could not analyse this M4A. Check playback, restart or remove and download the model again.',
        )
      else if (task === 'Removing')
        setError('Could not remove the model. Check browser storage and retry.')
      else
        setError(
          'Setup unavailable. Check your connection and retry or enter passages manually.',
        )
    } finally {
      if (active.current?.controller === controller) {
        active.current = undefined
        setJob(undefined)
      }
    }
  }

  function listen(seconds: number) {
    const player = audio.current
    if (!player) return
    player.currentTime = Math.max(0, seconds - 3)
    void player.play().catch(() => setError('Press play to hear the original.'))
  }

  return (
    <main
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()

        if (!canImport) return

        openTransferredMemo(
          event.dataTransfer.files,
          'Drop one M4A file or use Choose M4A.',
        )
      }}
      className={
        prototypeShellClassName +
        ' min-h-dvh bg-[#29152f] font-ui-body text-white'
      }
    >
      <div className="mx-auto max-w-xl">
        <header className="relative isolate h-72 px-5 pt-4">
          <img src={dusk} alt="" className="absolute inset-0 -z-10 size-full" />

          <div className="flex items-center justify-between gap-2">
            <PrototypeLogo name="trial" className="size-11" />

            <h1 className="m-0 text-lg font-semibold">Recitation Trial</h1>

            <PrototypePageMenu />
          </div>

          <p className="mt-4 text-center font-ui-heading text-3xl font-bold">
            One Voice Memo
          </p>
        </header>

        <section className="relative -mt-5 grid min-h-[calc(100dvh-16.75rem)] content-start gap-3 rounded-t-[2rem] bg-[#f5e9fa] px-5 pt-6 pb-12 text-[#36173f] wrap-anywhere">
          <h2 aria-live="polite" className="m-0 text-2xl leading-tight">
            {job ?? (notice || 'Optional passage recognition')}
          </h2>

          <p className="m-0 leading-snug">
            Audio stays on this device. Nothing is saved to your library.
            Closing clears your work.
          </p>

          {file ? (
            <div className="grid gap-2">
              <strong>{file.name || 'Voice Memo.m4a'}</strong>

              {url && (
                // biome-ignore lint/a11y/useMediaCaption: Local originals have no supplied transcript.
                <audio
                  aria-label="Original audio"
                  tabIndex={0}
                  controls
                  className="w-full min-w-0"
                  ref={audio}
                  src={url}
                  onLoadedMetadata={(event) => {
                    const seconds = event.currentTarget.duration
                    if (Number.isFinite(seconds) && seconds > 0)
                      setDuration(seconds)
                    else setError('Invalid audio. Choose a playable M4A.')
                  }}
                  onError={() => {
                    setDuration(0)
                    setError(
                      'Cannot play this file. Choose another M4A or enter passages manually.',
                    )
                  }}
                />
              )}

              {!job && (
                <button
                  type="button"
                  className={button}
                  onClick={() => choose()}
                >
                  Close memo
                </button>
              )}
            </div>
          ) : (
            <>
              <label
                className={`${button} cursor-pointer focus-within:outline-2`}
              >
                Choose M4A
                <input
                  className="sr-only"
                  type="file"
                  accept=".m4a,audio/mp4,audio/x-m4a"
                  disabled={selectionDisabled}
                  onChange={(event) => {
                    const selected = event.target.files?.[0]
                    if (!selected) return
                    if (!isM4A(selected)) {
                      setError('Choose an M4A from Files.')
                      event.target.value = ''
                    } else choose(selected)
                  }}
                />
              </label>

              {isIPhone && canImport && (
                <p className="m-0 leading-snug">
                  In Voice Memos, drag a recording until it lifts. Keep holding
                  it, switch back with another finger and drop it here.
                </p>
              )}

              {!isIPhone && (
                <label className="min-w-0 font-semibold">
                  Paste M4A
                  <input
                    className={`${field} font-normal placeholder:text-current focus:outline-2`}
                    inputMode="none"
                    disabled={selectionDisabled}
                    placeholder="Touch and hold, then tap Paste"
                    value=""
                    onChange={() => setError(pasteError)}
                    aria-invalid={error === pasteError}
                    aria-describedby={
                      error === pasteError ? 'paste-error' : undefined
                    }
                    onPaste={(event) => {
                      if (event.clipboardData.files.length) return

                      event.preventDefault()
                      setError(pasteError)
                    }}
                  />
                </label>
              )}
            </>
          )}

          {error && (
            <p
              id="paste-error"
              role="alert"
              className="m-0 font-semibold text-red-900"
            >
              {error}
            </p>
          )}

          {job ? (
            <>
              <progress
                aria-label={job}
                className="w-full accent-[#502256]"
                max={100}
                value={progress || undefined}
              />

              <p role="status" className="m-0">
                {progress ? `${progress}% · ` : ''}

                {job === 'Analysing'
                  ? 'Keep this tab open. Switching apps may pause analysis until you return.'
                  : 'Keep this page open.'}
              </p>

              {job !== 'Removing' && (
                <button
                  type="button"
                  className={primary}
                  onClick={() => {
                    active.current?.controller.abort()
                    setNotice('Cancelled. Original unchanged.')
                  }}
                >
                  Cancel
                </button>
              )}
            </>
          ) : editor ? (
            <Editor
              duration={duration}
              passage={editor === 'new' ? undefined : editor}
              onCancel={() => setEditor(undefined)}
              onChange={(draft) => {
                setItems(
                  [
                    ...items.filter((item) => item !== editor),
                    {
                      ...draft,
                      id: editor === 'new' ? crypto.randomUUID() : editor.id,
                      manual: true,
                    },
                  ].sort((a, b) => a.start - b.start),
                )
                setEditor(undefined)
                setNotice('Review passages')
              }}
            />
          ) : (
            <>
              {items.length > 0 && (
                <Review
                  items={items}
                  listen={duration ? listen : undefined}
                  onEdit={setEditor}
                  onDiscard={(item) => {
                    setItems(items.filter((entry) => entry !== item))
                    if (items.length === 1) setNotice('Passages discarded')
                  }}
                />
              )}

              {ready ? (
                <>
                  <span>Ready offline</span>

                  {file && (
                    <button
                      className={primary}
                      type="button"
                      disabled={!duration}
                      onClick={() => run('Analysing')}
                    >
                      {restart ? 'Restart' : 'Analyse memo'}
                    </button>
                  )}

                  <button
                    className={button}
                    type="button"
                    onClick={() => run('Removing')}
                  >
                    Remove model
                  </button>
                </>
              ) : quote ? (
                <>
                  <span>
                    Includes the model, offline worker, runtime and Qur’an
                    index, before compression. Download only on a trusted
                    connection.
                  </span>

                  <button
                    type="button"
                    className={primary}
                    onClick={() => run('Downloading')}
                  >
                    Download {(quote.bytes / 1000000).toFixed(1)} MB
                  </button>

                  <button
                    type="button"
                    className={button}
                    onClick={() => {
                      setQuote(undefined)
                      setNotice('On Wi-Fi, check the size again.')
                    }}
                  >
                    Wait for Wi-Fi
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={button}
                  onClick={() => run('Checking size')}
                >
                  Check download size
                </button>
              )}

              <button
                type="button"
                className={primary}
                onClick={() => setEditor('new')}
              >
                Enter manually
              </button>
            </>
          )}

          <details className="text-sm leading-relaxed">
            <summary className="min-h-11 cursor-pointer py-3">
              About this trial
            </summary>
            Check each edge by ear. Times are approximate. Repeating analysis
            replaces suggestions and keeps manual edits. Setup contacts Hugging
            Face for the <a href={source}>FastConformer model by mrmuminov</a>,
            based on NVIDIA FastConformer (CC BY 4.0). Qur’an text from the{' '}
            <a href="https://tanzil.net/">Tanzil Project</a> via Tilawa.{' '}
            <a href={`${import.meta.env.BASE_URL}recitation-trial-notices.txt`}>
              Licences and notices
            </a>
          </details>
        </section>
      </div>
    </main>
  )
}
