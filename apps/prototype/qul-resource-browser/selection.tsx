import { Button } from '@scratch-pages/ui'
import { useLibraryFiles } from '../src/app/prototype-layout'
import { getSignInHref } from '../src/app/account-location'
import { Downloads } from '../src/features/qul/downloads'
import { useEffect, useState } from 'react'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import {
  getAayah,
  getPlayingWord,
  loadQulPassage,
  type QulPassage,
} from '../src/features/qul/passage'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import {
  getSource,
  getResourceUrl,
  selectionSources as sources,
} from '../src/features/qul/catalogue'

function RecordPreview({
  data,
  reference,
}: {
  readonly data: QulPassage
  readonly reference: WordReference
}) {
  const [notice, setNotice] = useState('')
  const record = JSON.stringify({ ref: reference, ...data }, null, 2)

  async function copy() {
    try {
      await navigator.clipboard.writeText(record)
      setNotice('Record copied.')
    } catch {
      setNotice('Select and copy the text above.')
    }
  }

  return (
    <>
      <textarea
        aria-label="Record preview"
        className="mb-3 block w-full rounded-ui-control border border-solid border-ui-border bg-ui-background p-3 font-mono text-sm text-ui-foreground"
        rows={9}
        readOnly
        value={record}
      />

      <Button icon="copy" onClick={copy}>
        Copy record
      </Button>

      {notice && <p role="status">{notice}</p>}
    </>
  )
}

type Playback = {
  readonly playing: WordReference | undefined
  readonly onWord: (ref: WordReference | undefined) => void
}

function Recording({
  data,
  aayah,
  playing,
  onWord,
  compact,
  toggle,
}: Playback & {
  readonly data: QulPassage
  readonly aayah: string
  readonly compact: boolean
  readonly toggle: () => void
}) {
  const [repeat, setRepeat] = useState(false)
  const [error, setError] = useState(false)

  return (
    <section className="mb-3">
      <div className="flex items-center justify-between text-sm">
        <b>Al-Husary · {aayah}</b>

        <Button size="compact" variant="outline" onClick={toggle}>
          {compact ? 'Study' : 'Listen'}
        </Button>

        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={repeat}
            onChange={(event) => setRepeat(event.target.checked)}
          />
          Repeat
        </label>
      </div>

      {/* biome-ignore lint/a11y/useMediaCaption: The selected Mushaf aayah is the Arabic transcript of this recitation. */}
      <audio
        controls
        preload="none"
        className="w-full"
        aria-label={`Al-Husary ${aayah}`}
        loop={repeat}
        src={data.audio.audio_url}
        onTimeUpdate={(event) =>
          onWord(getPlayingWord(data, aayah, event.currentTarget.currentTime))
        }
        onEnded={() => onWord(undefined)}
        onError={() => {
          onWord(undefined)
          setError(true)
        }}
        onPlaying={() => setError(false)}
      />

      {playing && (
        <span role="status" className="text-sm text-ui-primary">
          Playing {playing}
        </span>
      )}

      {!data.sync && <p>Word timing unavailable for this aayah.</p>}

      {error && (
        <p role="alert">
          Audio unavailable. Check your connection and reopen Explore.
        </p>
      )}
    </section>
  )
}

export function Selection({
  word,
  go,
  ...playback
}: Playback & {
  readonly word: MushafWordActivation
  readonly go: (key: string) => void
}) {
  const [data, setData] = useState<QulPassage | null | 'failed'>()
  const [attempt, setAttempt] = useState(0)
  const [compact, setCompact] = useState(false)
  const files = useLibraryFiles()

  // A retry must load the same occurrence again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: retry counter
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    void loadQulPassage(word.ref, signal, files).then(
      (value) => {
        if (!signal.aborted) setData(value)
      },
      () => {
        if (!signal.aborted) setData('failed')
      },
    )

    return () => controller.abort()
  }, [word.ref, attempt, files])

  if (data === undefined) return <p role="status">Loading QUL resources…</p>

  if (data === 'failed')
    return (
      <div role="alert">
        Could not load this surah.{' '}
        <Button
          onClick={() => {
            setData(undefined)
            setAttempt((value) => value + 1)
          }}
        >
          Retry
        </Button>
      </div>
    )

  if (!data)
    return (
      <p>
        <a
          className="inline-flex min-h-11 items-center font-semibold text-ui-primary underline"
          href={getSignInHref(new URL(window.location.href))}
        >
          Sign in to your QUL library
        </a>

        <span className="block">
          Open All sources to browse the public catalogue.
        </span>
      </p>
    )

  return (
    <>
      <Recording
        data={data}
        aayah={getAayah(word.ref)}
        {...playback}
        compact={compact}
        toggle={() => setCompact(!compact)}
      />

      {!compact && (
        <>
          <div className="flex items-center justify-between gap-3 rounded-ui-control bg-ui-background p-3">
            <b lang="ar" dir="rtl" className="text-3xl">
              {word.text}
            </b>

            <span>
              {word.ref} · Juz {data.juz}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-2 text-sm text-ui-muted">
            <div>
              <dt>Root</dt>

              <dd className="m-0 text-xl text-ui-primary">
                <span dir="rtl" lang="ar">
                  {data.root ?? '—'}
                </span>
              </dd>
            </div>

            <div>
              <dt>Lemma</dt>

              <dd className="m-0 text-xl text-ui-primary">
                <span dir="rtl" lang="ar">
                  {data.lemma ?? '—'}
                </span>
              </dd>
            </div>
          </dl>

          <h3 className="text-sm text-ui-muted">
            Pickthall · {getAayah(word.ref)}
          </h3>

          <p className="font-serif text-lg leading-relaxed">
            {data.translation}
          </p>

          <Downloads reference={word.ref} />

          <details className="border-0 border-t border-solid border-ui-border">
            <summary className="cursor-pointer py-4 font-semibold">
              Tafsir
            </summary>

            <b>English Al-Mukhtasar · {data.commentaryKey}</b>

            <p className="font-serif text-lg leading-relaxed">
              {data.commentary}
            </p>
          </details>

          <details className="border-0 border-t border-solid border-ui-border">
            <summary className="cursor-pointer py-4 font-semibold">
              Topics &amp; similar aayahs
            </summary>

            <div className="flex flex-wrap gap-2">
              {data.topics.map((topic) => (
                <span
                  key={topic}
                  className="rounded-ui-control bg-ui-background px-3 py-2 text-sm"
                >
                  {topic}
                </span>
              ))}
            </div>

            <p className="text-sm text-ui-muted">
              {data.similar.length
                ? 'Open a matching passage'
                : 'No similar aayahs listed.'}
            </p>

            <div className="flex flex-wrap gap-2">
              {data.similar.map((match) => (
                <Button
                  key={match.matched_ayah_key}
                  variant="outline"
                  onClick={() => go(match.matched_ayah_key)}
                >
                  {match.matched_ayah_key} · {match.score}%
                </Button>
              ))}
            </div>
          </details>

          <details className="border-0 border-t border-solid border-ui-border">
            <summary className="cursor-pointer py-4 font-semibold">
              Source details
            </summary>

            <p className="text-sm">
              Root and lemma by Kais Dukes, Quranic Arabic Corpus. Audio for
              personal use. Open QUL for attribution and terms.
            </p>

            <div className="grid grid-cols-2">
              {sources.map(([label, slug]) => (
                <a
                  className="py-3 text-ui-primary"
                  key={slug}
                  href={getResourceUrl(getSource(slug))}
                  target="_blank"
                  rel="noreferrer"
                >
                  {label}
                </a>
              ))}
            </div>

            <h3>Combined record</h3>

            <RecordPreview reference={word.ref} data={data} />
          </details>
        </>
      )}
    </>
  )
}
