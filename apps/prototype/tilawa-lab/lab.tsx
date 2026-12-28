import type { MemorizationPassage, Tilawa } from '@tilawa/core'
import { useState, useEffect } from 'react'
import { PrototypeTitleRow } from '../src/app/prototype-layout'
import { PrototypeLogo } from '../src/app/prototype-logo'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { chapters, getAayahs } from './reference'
import { analyse, prepareEngine, restoreEngine } from './recognition'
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
const field =
  'mt-1 min-h-11 w-full rounded-lg border border-stone-400 bg-transparent px-3 py-3 text-base disabled:opacity-100 disabled:text-green-950'

export default function TilawaLab() {
  const [engine, setEngine] = useState<Tilawa>()
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [passage, setPassage] = useState<MemorizationPassage>({
    surah: 112,
    fromAyah: 1,
    toAyah: 4,
  })
  const [free, setFree] = useState(false)
  const [takes, setTakes] = useState<readonly SavedTake[]>([])
  const [selected, select] = useState<number>()
  const [tab, setTab] = useState('Record')
  const take = takes.find((item) => item.id === selected) ?? takes[0]
  const verses = getAayahs(passage.surah)

  useEffect(() => {
    if (!globalThis.indexedDB) return
    void loadTakes()
      .then(setTakes)
      .catch(() =>
        setError('Could not open local recordings. Check browser storage.'),
      )
  }, [])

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

  useEffect(
    () => () => {
      void engine?.dispose()
    },
    [engine],
  )

  useEffect(() => {
    let closed = false
    void restoreEngine(setBusy)
      .then((loaded) => {
        if (closed) {
          void loaded?.dispose()
          return
        }
        setEngine(loaded)
      })
      .catch(() =>
        setError('Could not restore Tilawa. Reconnect and prepare again.'),
      )
      .finally(() => setBusy(''))

    return () => {
      closed = true
    }
  }, [])

  async function prepare() {
    setBusy('Preparing…')
    setError('')
    try {
      setEngine(await prepareEngine(setBusy))
    } catch (reason) {
      setError(
        `Could not prepare Tilawa. Check your connection and retry. ${String(reason)}`,
      )
    } finally {
      setBusy('')
    }
  }

  async function review(audio: Blob) {
    if (!engine) return

    setBusy('Checking your recitation…')
    setError('')
    try {
      const result = await analyse(engine, audio, free ? null : passage)
      const item = { ...result, id: Date.now(), decisions: {}, missed: [] }

      await saveTake(item)
      setTakes((current) => [item, ...current])
      open(item)
    } catch (reason) {
      setError(
        `Could not analyse or save this take. Check storage or try a WAV file. ${String(reason)}`,
      )
    } finally {
      setBusy('')
    }
  }

  return (
    <main
      className={`${prototypeShellClassName} min-h-dvh bg-[#fcfaf4] px-4 py-6 font-ui-body text-green-950 **:focus-visible:outline-3 **:focus-visible:outline-offset-2 **:focus-visible:outline-green-800 [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:font-semibold [&_button]:disabled:opacity-60`}
    >
      <div className="mx-auto max-w-xl">
        <PrototypeTitleRow>
          <div className="flex grow flex-wrap items-center gap-2">
            <PrototypeLogo name="tilawa" className="size-8" />

            <strong className="font-serif text-2xl">Tilawa Lab</strong>

            {engine && <span className="ml-auto text-sm">Offline ready</span>}
          </div>
        </PrototypeTitleRow>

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
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ))}
        </nav>

        {busy && <p role="status">{busy}</p>}

        {error && (
          <p role="alert" className="break-words text-red-800">
            {error}
          </p>
        )}

        {tab === 'Compare' && (
          <Compare takes={takes} open={open} remove={remove} />
        )}

        {tab === 'Review' && take && (
          <Review
            key={take.id}
            name={getTakeName(takes.length - takes.indexOf(take))}
            take={take}
            save={save}
          />
        )}

        {tab === 'Record' && (
          <section>
            {(!recording || free) && (
              <h1 className="my-6 font-serif text-4xl">New take</h1>
            )}

            <fieldset
              disabled={!!busy || recording}
              className={
                recording && !free
                  ? 'hidden'
                  : 'm-0 grid min-w-0 gap-5 border-0 p-0'
              }
            >
              <div className="grid grid-cols-2 rounded-lg border border-stone-300">
                {['Set passage', 'Free recitation'].map((label, i) => (
                  <button
                    type="button"
                    key={label}
                    aria-pressed={free === (i === 1)}
                    className="border-0 bg-transparent text-base text-green-950 aria-pressed:bg-green-900 aria-pressed:text-white"
                    onClick={() => setFree(i === 1)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {!free && (
                <>
                  <label>
                    Surah
                    <select
                      className={field}
                      value={passage.surah}
                      onChange={(e) => {
                        const surah = Number(e.target.value)

                        setPassage({
                          surah,
                          fromAyah: 1,
                          toAyah: getAayahs(surah).length,
                        })
                      }}
                    >
                      {chapters.map((name, i) => (
                        <option key={name} value={i + 1}>
                          {i + 1} · {name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-4">
                    <label>
                      From
                      <select
                        className={field}
                        value={passage.fromAyah}
                        onChange={(e) => {
                          const fromAyah = Number(e.target.value)

                          setPassage({
                            ...passage,
                            fromAyah,
                            toAyah: Math.max(fromAyah, passage.toAyah),
                          })
                        }}
                      >
                        {verses.map(([, a]) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                    </label>

                    <label>
                      To
                      <select
                        className={field}
                        value={passage.toAyah}
                        onChange={(e) =>
                          setPassage({
                            ...passage,
                            toAyah: Number(e.target.value),
                          })
                        }
                      >
                        {verses.slice(passage.fromAyah - 1).map(([, a]) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </>
              )}
            </fieldset>

            <fieldset
              disabled={!!busy}
              className="mx-0 mt-6 grid min-w-0 gap-4 border-0 border-t border-solid border-stone-300 px-0 pt-6"
            >
              {engine && (
                <Recorder
                  engine={engine}
                  passage={free ? null : passage}
                  finish={review}
                  active={setRecording}
                />
              )}

              {engine && !recording && (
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

              {engine && (
                <small className="text-center">
                  Audio stays in this browser. Delete takes in Compare.
                </small>
              )}

              {!engine && (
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
          </section>
        )}
      </div>
    </main>
  )
}
