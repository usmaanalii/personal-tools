import { Button } from '@scratch-pages/ui'
import {
  useLibraryFiles,
  usePrototypeSession,
} from '../../app/prototype-layout'
import { useEffect, useState } from 'react'
import { loadLibrary, loadRecord, loadPages } from './library'
import { getResourceUrl, type QulResource } from './catalogue'
import type { WordReference } from '../mushaf/mushaf-source'
import { getAayah } from './passage'
import { GlyphPreview, ResourceRecord } from './resource-record'

function FontSample({
  face,
  source,
  id,
}: {
  readonly face: FontFace
  readonly source: string
  readonly id: number
}) {
  const samples: Record<number, string> = {
    238: 'ﭑ ﭒ ﭓ ﭔ',
    249: 'ﱁ ﱂ ﱃ ﱄ',
    240: 'ﱁ ﱂ ﱃ ﱄ',
    459: 'juz001',
    593: 'juz001',
    458: 'ﱅ',
    456: 'surah001',
    455: 'surah001',
    457: 'surah001',
    591: 'surah002',
    237: 'surah001',
  }

  return (
    <GlyphPreview
      face={face}
      source={source}
      label="Font sample"
      text={samples[id] ?? 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'}
    />
  )
}

function Preview({
  resource,
  reference,
  page,
}: {
  readonly resource: QulResource
  readonly reference: WordReference
  readonly page: number
}) {
  const files = useLibraryFiles()
  const [result, setResult] = useState<
    Awaited<ReturnType<typeof loadRecord>> | 'failed'
  >()

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    void loadRecord(resource, reference, signal, page, files).then(
      (value) => {
        if (!signal.aborted) setResult(value)
      },
      () => {
        if (!signal.aborted) setResult('failed')
      },
    )

    return () => controller.abort()
  }, [resource, reference, page, files])

  if (result === undefined) return <p role="status">Loading…</p>
  if (result === 'failed')
    return <p role="alert">Could not open this resource.</p>
  if (!result) return <p>No entry for this aayah.</p>
  if ('face' in result && result.face)
    return (
      <FontSample source={result.text} id={resource.id} face={result.face} />
    )
  if ('image' in result && result.image)
    return (
      <img
        src={result.image}
        className="w-full bg-white"
        alt={
          resource.type === 'mushaf-layout'
            ? `Layout page ${page}`
            : resource.name
        }
      />
    )
  if ('glyph' in result && result.glyph)
    return (
      <ResourceRecord
        resource={resource}
        record={result.record}
        aayah={getAayah(reference)}
      >
        <GlyphPreview {...result.glyph} text={result.text} />
      </ResourceRecord>
    )
  if (!result.text)
    return (
      <ResourceRecord
        resource={resource}
        record={result.record}
        aayah={getAayah(reference)}
      />
    )

  const arabic =
    (resource.type === 'quran-script' && !resource.toParam.includes('glyph')) ||
    resource.type === 'morphology' ||
    (resource.language === 'Arabic' && resource.type !== 'recitation')

  return (
    <ResourceRecord
      resource={resource}
      record={result.record}
      aayah={getAayah(reference)}
    >
      {resource.toParam.startsWith('qpc-warsh-script') && (
        <p role="note">
          Warsh {getAayah(reference)} · Aayah numbering differs from Hafs.
          Compare the text before using this reference.
        </p>
      )}

      {'audio' in result && (
        // biome-ignore lint/a11y/useMediaCaption: The selected passage is shown in the Mushaf.
        <audio
          className="w-full"
          controls
          preload="none"
          aria-label={result.text}
          src={result.audio}
        />
      )}

      <p
        className="whitespace-pre-line wrap-anywhere font-serif text-xl leading-loose"
        dir={arabic ? 'rtl' : 'auto'}
        lang={arabic ? 'ar' : 'en'}
      >
        {result.text}
      </p>
    </ResourceRecord>
  )
}

function Samples({
  resource,
  reference,
}: {
  readonly resource: QulResource
  readonly reference: WordReference
}) {
  const files = useLibraryFiles()
  const [pages, setPages] = useState<number[] | null>()
  const [index, setIndex] = useState(0)
  const layout = resource.type === 'mushaf-layout'

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    void loadPages(resource, signal, files).then(
      (value) => {
        if (!signal.aborted) setPages(value)
      },
      () => {
        if (!signal.aborted) setPages(null)
      },
    )

    return () => controller.abort()
  }, [resource, files])

  if (pages === undefined) return <p role="status">Loading…</p>
  const page = pages?.[index]
  if (!pages || !page) return <p role="alert">No samples available.</p>

  return (
    <>
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          aria-label={layout ? 'Previous layout page' : 'Previous sample'}
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          Previous
        </Button>

        <span>
          {layout ? 'Page' : 'Sample'} {page}
        </span>

        <Button
          variant="outline"
          aria-label={layout ? 'Next layout page' : 'Next sample'}
          disabled={index === pages.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          Next
        </Button>
      </div>

      <Preview
        key={page}
        page={page}
        reference={reference}
        resource={resource}
      />
    </>
  )
}

export function ResourcePreview({
  resource,
  reference,
}: {
  readonly resource: QulResource
  readonly reference: WordReference
}) {
  if (['mushaf-layout', 'font'].includes(resource.type))
    return (
      <Samples key={resource.id} resource={resource} reference={reference} />
    )

  return (
    <Preview
      key={`${resource.id}:${reference}`}
      page={1}
      reference={reference}
      resource={resource}
    />
  )
}

export function useLibrary(open: boolean) {
  const files = useLibraryFiles()
  const [items, setItems] = useState<QulResource[] | null>()

  useEffect(() => {
    if (!open) return

    const controller = new AbortController()
    const { signal } = controller
    void loadLibrary(signal, files).then(
      (value) => {
        if (!signal.aborted) setItems(value)
      },
      () => {
        if (!signal.aborted) setItems(null)
      },
    )

    return () => controller.abort()
  }, [open, files])

  return items
}

export function Downloads({
  reference,
}: {
  readonly reference: WordReference
}) {
  const session = usePrototypeSession()
  const account =
    session?.status === 'authenticated' ? session.identity.id : 'guest'

  return <DownloadPicker key={account} reference={reference} />
}

function DownloadPicker({ reference }: { readonly reference: WordReference }) {
  const [open, setOpen] = useState(false)
  const items = useLibrary(open)
  const [id, setId] = useState('')
  const [category, setCategory] = useState('')
  const resource = items?.find((item) => String(item.id) === id)

  if (!open)
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        Browse downloads
      </Button>
    )
  if (items === undefined) return <p role="status">Loading downloads…</p>
  if (!items) return <p role="alert">Download library unavailable.</p>

  const types = [...new Set(items.map((item) => item.type))]
  const filtered = items.filter((item) => !category || item.type === category)

  return (
    <section className="my-3 grid min-w-0 grid-cols-1 gap-3">
      <label>
        Category
        <select
          className="ui-field mt-1 block w-full"
          aria-label="Category"
          value={category}
          onChange={(event) => {
            setId('')
            setCategory(event.target.value)
          }}
        >
          <option value="">All downloads ({items.length})</option>

          {types.map((type) => (
            <option key={type} value={type}>
              {type
                .replaceAll('-', ' ')
                .replace(/^./, (first) => first.toUpperCase())}
            </option>
          ))}
        </select>
      </label>

      <label className="min-w-0">
        Resource
        <select
          className="ui-field mt-1 block w-full min-w-0"
          value={id}
          onChange={(event) => {
            setId(event.target.value)
          }}
        >
          <option value="">Choose a download</option>

          {filtered.map((item) => (
            <option key={item.id} value={item.id}>
              {item.language ? `${item.language} · ` : ''}

              {item.name}
            </option>
          ))}
        </select>
      </label>

      {resource && (
        <>
          <a
            className="py-3 text-ui-primary"
            href={getResourceUrl(resource)}
            target="_blank"
            rel="noreferrer"
          >
            {resource.name} ↗
          </a>

          {resource.toParam === 'tafsir-ibn-uthaymeen' && (
            <p role="note">
              This browser export differs from the catalogue checksum. Check the
              edition before reuse.
            </p>
          )}

          <ResourcePreview resource={resource} reference={reference} />
        </>
      )}
    </section>
  )
}
