import { normalizeArabic } from '../src/features/quran/normalize-arabic'
import {
  AudioQuerySchema,
  chapterReciters,
  ayahReciters,
  type AudioQuery,
} from '@scratch-pages/api-contracts/quran-explorer'
import { Button } from '@scratch-pages/ui'
import { useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { createReaderClient } from '../src/features/quran/reader-client'
import { useState, useRef, useCallback } from 'react'

const denied = { type: 'insufficient_scope', success: false }

export function Qiraat({ inspect }: { readonly inspect: boolean }) {
  return (
    <section
      className="my-3 text-sm leading-relaxed"
      aria-label="Qira’at access"
    >
      <h2 className="my-1 text-base">Qira’at · Access required</h2>

      <p className="my-1">
        Readers, transmitters, junctures and reading matrices require the{' '}
        <code>qiraat.read</code> grant. Open API to browse all 11 operations.
      </p>

      <details open={inspect}>
        <summary className="cursor-pointer py-3 font-medium focus-visible:outline-ui-focus">
          Recorded response · 403 Forbidden
        </summary>

        <p>
          Production check · 28 December 2026. These four requests returned the
          same access error. No live readings are loaded.
        </p>

        <code className="block wrap-anywhere">
          GET /content/api/v4/qiraat/readers?language=en
        </code>

        <code className="block wrap-anywhere">
          GET /content/api/v4/qiraat/transmitters?language=en
        </code>

        <code className="block wrap-anywhere">
          GET /content/api/v4/qiraat/junctures/by_verse/2:120?language=en
        </code>

        <code className="block wrap-anywhere">
          GET /content/api/v4/qiraat/matrix/by_verse/2:120?language=en
        </code>

        <figure className="m-0" aria-label="Qira’at access response">
          <pre className="whitespace-pre-wrap wrap-anywhere rounded-ui-control bg-ui-background p-3">
            {JSON.stringify(denied, null, 2)}
          </pre>
        </figure>
      </details>
    </section>
  )
}

function Player({
  url,
  label,
  attach,
}: {
  readonly url: string
  readonly label: string
  readonly attach: (node: HTMLAudioElement | null) => void
}) {
  const [failed, setFailed] = useState(false)

  if (failed)
    return (
      <div>
        <p role="alert">
          Recording unavailable. Try again or choose a different source.
        </p>

        <Button onClick={() => setFailed(false)}>Retry playback</Button>
      </div>
    )

  return (
    // biome-ignore lint/a11y/useMediaCaption: The Mushaf provides the Arabic text of the recitation.
    <audio
      ref={attach}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
          event.stopPropagation()
      }}
      onError={() => setFailed(true)}
      controls
      preload="metadata"
      className="w-full"
      aria-label={`${label} audio`}
      src={url}
    />
  )
}

export function Recitation({
  ayah,
  position,
  tab,
  text,
}: {
  readonly text: string | undefined
  readonly ayah: string
  readonly position: string | undefined
  readonly tab: string
}) {
  const client = useAccountQueryClient()
  const player = useRef<HTMLAudioElement>(null)
  const attach = useCallback((node: HTMLAudioElement | null) => {
    player.current?.pause()
    player.current = node
  }, [])
  const [chapterReciter, setChapterReciter] = useState('7')
  const [reciter, setReciter] = useState('7')
  const [mode, setMode] = useState<AudioQuery['mode']>('ayah')
  const isWord = mode === 'word'
  const missing = isWord && !position
  const chapter = ayah.split(':')[0]
  const isChapter = mode === 'chapter'
  const selected = isChapter ? chapterReciter : reciter
  const choose = isChapter ? setChapterReciter : setReciter
  const options = isChapter ? chapterReciters : ayahReciters
  const input: AudioQuery = {
    ayah,
    mode,
    id: isWord ? (position ?? '') : selected,
  }
  const result = useQuery(
    {
      enabled: !missing,
      queryKey: ['explorer-audio', input],
      queryFn: ({ signal }) =>
        createReaderClient(getSupabaseConfig()).getExplorerAudio(input, signal),
    },
    client,
  )
  const data = result.data
  const label = {
    word: `Word ${ayah}:${position}`,
    ayah: `Aayah ${ayah}`,
    chapter: `Chapter ${chapter}`,
  }[mode]
  const start = data?.start
  const mismatch =
    isWord &&
    data &&
    (!data.text ||
      !text ||
      normalizeArabic(data.text) !== normalizeArabic(text))
  const timings = data?.segments.filter(
    (row) =>
      row.position <= Number(position) &&
      (row.through ?? row.position) >= Number(position),
  )

  if (tab === 'Sources') return null

  return (
    <section aria-label="Recitation" className="my-3 min-w-0 text-sm">
      <select
        aria-label="Playback"
        className="ui-field mb-2 min-h-11 w-full"
        value={mode}
        onChange={(event) =>
          setMode(AudioQuerySchema.shape.mode.parse(event.target.value))
        }
      >
        <option value="ayah">Aayah · {ayah}</option>

        <option value="word">Word{position && ` · ${ayah}:${position}`}</option>

        <option value="chapter">Chapter · {chapter}</option>
      </select>

      {!isWord && (
        <select
          aria-label="Reciter"
          className="ui-field mb-2 min-h-11 w-full"
          value={selected}
          onChange={(event) => choose(event.target.value)}
        >
          {Object.entries(options).map(([id, name]) => (
            <option key={id} value={id}>
              {name} · ID {id}
            </option>
          ))}
        </select>
      )}

      {missing && <p role="status">Select a word on the page to hear it.</p>}

      {!missing && result.isPending && (
        <p role="status">Loading audio for {ayah}…</p>
      )}

      {result.isError && (
        <div>
          <p role="alert">
            Audio unavailable for {ayah}. Try again or choose another source.
          </p>

          <Button onClick={() => void result.refetch()}>Retry audio</Button>
        </div>
      )}

      {mismatch && (
        <p role="alert">Word audio does not match this selection.</p>
      )}

      {data && !mismatch && (
        <>
          <Player
            key={`${ayah}:${position}:${mode}:${data.id}`}
            attach={attach}
            label={label}
            url={data.url}
          />

          {isChapter && start !== undefined && (
            <>
              <p>
                Aayah {ayah} · {start}–{data.end} ms
              </p>

              <Button
                variant="outline"
                size="compact"
                onClick={() => {
                  if (player.current) player.current.currentTime = start / 1000
                }}
              >
                Go to {ayah}
              </Button>
            </>
          )}

          {!isWord && !position && data.segments.length > 0 && (
            <p>
              {data.segments.length} timing{' '}
              {data.segments.length === 1 ? 'segment' : 'segments'} · Select a
              word to inspect its timing.
            </p>
          )}

          {!isWord &&
            (!data.segments.length || (position && !timings?.length)) && (
              <p>Word timing unavailable.</p>
            )}

          {timings?.map((row) => (
            <p key={row.start} className="my-2 text-ui-muted">
              Word {row.position}
              {row.through && `–${row.through}`} · {row.start}–{row.end} ms
            </p>
          ))}

          <details open={tab === 'API'}>
            <summary className="cursor-pointer py-3 font-medium focus-visible:outline-ui-focus">
              API response · 200 OK
            </summary>

            <code className="block wrap-anywhere">
              GET /content/api/v4/{data.path}
            </code>

            <p>Quran Foundation · {data.environment} · Selected fields</p>

            <figure className="m-0" aria-label="Audio response">
              <pre className="whitespace-pre-wrap wrap-anywhere rounded-ui-control bg-ui-background p-3">
                {JSON.stringify(data, null, 2)}
              </pre>
            </figure>
          </details>
        </>
      )}
    </section>
  )
}
