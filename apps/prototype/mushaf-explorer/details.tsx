import { normalizeArabic } from '../src/features/quran/normalize-arabic'
import type { MushafWordActivation } from '../src/features/mushaf/mushaf-page'
import { Button } from '@scratch-pages/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { z } from 'zod'
import type {
  DetailQuery,
  ExplorerVerseSchema,
} from '@scratch-pages/api-contracts/quran-explorer'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { createReaderClient } from '../src/features/quran/reader-client'

const scripts = [
  ['text_uthmani', 'Uthmani'],
  ['text_imlaei', 'Imla’i'],
  ['text_indopak', 'IndoPak'],
  ['text_uthmani_simple', 'Uthmani simple'],
  ['text_imlaei_simple', 'Imla’i simple'],
] as const

function QuranText({
  verse,
}: {
  readonly verse: z.infer<typeof ExplorerVerseSchema>
}) {
  const [script, setScript] = useState('text_uthmani')
  const field = scripts.find(([key]) => key === script)?.[0] ?? 'text_uthmani'

  return (
    <>
      <select
        aria-label="Arabic script"
        className="ui-field w-full"
        value={script}
        onChange={(event) => setScript(event.target.value)}
      >
        {scripts.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>

      <p lang="ar" dir="rtl" className="my-3 text-2xl leading-loose">
        {verse[field]}
      </p>

      <p className="text-sm">Foundation · page {verse.page_number}</p>

      <p className="text-sm text-ui-muted">
        Juz {verse.juz_number} · Hizb {verse.hizb_number} · Rubʿ{' '}
        {verse.rub_el_hizb_number} · Ruku {verse.ruku_number} · Manzil{' '}
        {verse.manzil_number}
      </p>
    </>
  )
}

type Selection = MushafWordActivation | undefined

function Words({
  verse,
  selected,
}: {
  readonly verse: z.infer<typeof ExplorerVerseSchema>
  readonly selected: Selection
}) {
  const grouped = Object.groupBy(verse.words, (word) => word.position)
  const unique = verse.words.filter(
    (word) => grouped[word.position]?.length === 1,
  )
  const match = unique.find(
    (word) => `${verse.verse_key}:${word.position}` === selected?.ref,
  )
  const verified =
    selected &&
    match &&
    [match.text_qpc_hafs, match.text_uthmani].some(
      (text) => normalizeArabic(text) === normalizeArabic(selected.text),
    )
  const position = verified ? match.position : undefined

  return (
    <>
      {verified && (
        <section
          aria-label="Selected word"
          className="rounded-ui-control bg-ui-background p-3"
        >
          <strong className="text-sm text-ui-primary">
            Selected word · {selected.ref}
          </strong>

          <p className="my-1">
            {[match.translation?.text, match.transliteration?.text]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </section>
      )}

      {selected && !verified && (
        <p role="status">No verified match for {selected.ref}.</p>
      )}

      {!unique.length && <p>Word data unavailable.</p>}

      <ol className="m-0 list-none p-0">
        {unique.map((word) => (
          <li
            key={word.position}
            aria-current={word.position === position}
            className="border-0 border-b border-solid border-ui-border p-2 aria-current:bg-ui-background"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-ui-muted">
                {verse.verse_key}:{word.position} · Line {word.line_number}
              </span>

              <span dir="rtl" lang="ar" className="text-2xl">
                {word.text_uthmani}
              </span>
            </div>

            <p className="my-1">{word.translation?.text}</p>

            <span className="text-sm text-ui-muted">
              {word.transliteration?.text}
            </span>
          </li>
        ))}
      </ol>
    </>
  )
}

export type DetailTool =
  | DetailQuery['view']
  | 'words'
  | 'translation'
  | 'study'
  | 'audio'
  | 'qiraat'

function getView(tool: DetailTool | undefined) {
  if (
    tool === 'translation' ||
    tool === 'study' ||
    tool === 'audio' ||
    tool === 'qiraat'
  )
    return undefined

  return tool === 'words' ? 'verse' : tool
}

export function Details({
  ayah,
  tab,
  selected,
  tool,
  setView,
}: {
  readonly ayah: string
  readonly tab: string
  readonly selected: Selection
  readonly tool: DetailTool | undefined
  readonly setView: (tool: DetailTool) => void
}) {
  const view = getView(tool)
  const client = useAccountQueryClient()
  const result = useQuery(
    {
      queryKey: ['explorer', ayah, view],
      enabled: Boolean(view),
      queryFn: ({ signal }) =>
        createReaderClient(getSupabaseConfig()).getExplorerDetails(
          { ayah, view: view ?? 'verse' },
          signal,
        ),
    },
    client,
  )
  const response = result.data
  const intro = tool === 'intro-en' || tool === 'intro-ar'
  const arabic = tool === 'intro-ar'
  const inspect = tab === 'API'

  if (tab === 'Sources' || (inspect && !view)) return null

  return (
    <section className="my-3 grid min-w-0 gap-3" aria-label="Aayah details">
      {!inspect && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant={tool === 'verse' ? 'primary' : 'outline'}
            aria-pressed={tool === 'verse'}
            onClick={() => setView('verse')}
          >
            Quran text
          </Button>

          <Button
            size="compact"
            variant={tool === 'words' ? 'primary' : 'outline'}
            aria-pressed={tool === 'words'}
            onClick={() => setView('words')}
          >
            Word by word
          </Button>

          <Button
            size="compact"
            variant={tool === 'layouts' ? 'primary' : 'outline'}
            aria-pressed={tool === 'layouts'}
            onClick={() => setView('layouts')}
          >
            Mushaf layouts
          </Button>

          <Button
            size="compact"
            variant={intro ? 'primary' : 'outline'}
            aria-pressed={intro}
            onClick={() => setView('intro-en')}
          >
            Introduction
          </Button>

          {tool !== 'translation' && (
            <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm">Saheeh International</span>

              <Button size="compact" onClick={() => setView('translation')}>
                Read translation
              </Button>
            </div>
          )}
        </div>
      )}

      {intro && !inspect && (
        <select
          className="ui-field w-full"
          aria-label="Introduction language"
          value={tool}
          onChange={(event) =>
            setView(event.target.value === 'intro-ar' ? 'intro-ar' : 'intro-en')
          }
        >
          <option value="intro-en">English</option>

          <option value="intro-ar">Arabic</option>
        </select>
      )}

      {view && result.isPending && <p role="status">Loading details…</p>}

      {result.isError && (
        <div>
          <p role="alert">Details unavailable for {ayah}.</p>

          <Button onClick={() => void result.refetch()}>Retry details</Button>
        </div>
      )}

      {response && (
        <>
          <details open={inspect} className="min-w-0 text-sm">
            <summary className="cursor-pointer py-3 font-medium focus-visible:outline-ui-focus">
              API response · 200 OK
            </summary>

            <code className="block wrap-anywhere">
              GET /content/api/v4/{response.path}
            </code>

            <p className="text-ui-muted">
              Quran Foundation · {response.environment} · Selected fields
            </p>

            <figure className="m-0" aria-label="Details response">
              <pre className="whitespace-pre-wrap wrap-anywhere rounded-ui-control bg-ui-background p-3">
                {JSON.stringify(response.data, null, 2)}
              </pre>
            </figure>
          </details>

          <div hidden={inspect}>
            {'verse' in response.data && tool === 'verse' && (
              <QuranText verse={response.data.verse} />
            )}

            {'verse' in response.data && tool === 'words' && (
              <Words verse={response.data.verse} selected={selected} />
            )}

            {'chapter_info' in response.data && (
              <div>
                <small className="text-ui-muted" dir="auto">
                  {response.data.chapter_info.source} · ID{' '}
                  {response.data.chapter_info.resource_id}
                </small>

                <p
                  lang={arabic ? 'ar' : 'en'}
                  dir={arabic ? 'rtl' : 'ltr'}
                  className="whitespace-pre-line leading-loose"
                >
                  {response.data.chapter_info.text}
                </p>
              </div>
            )}

            {'mushafs' in response.data && (
              <div>
                <p className="text-sm text-ui-muted">
                  Compare {response.data.mushafs.length} layouts. Change the
                  reading edition in Profile.
                </p>

                {response.data.mushafs.map((layout) => (
                  <div
                    key={layout.id}
                    className="grid gap-1 border-0 border-b border-solid border-ui-border py-3"
                  >
                    <strong>{layout.name}</strong>

                    <span className="text-sm">
                      {layout.pages_count} pages · {layout.lines_per_page} lines
                      · {layout.qirat.name}
                    </span>

                    <small className="text-ui-muted">
                      ID {layout.id} · {layout.mushaf_type} · {layout.font}
                    </small>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
