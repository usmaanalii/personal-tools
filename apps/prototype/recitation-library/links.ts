import { createStore, del, get, set, update } from 'idb-keyval'
import { z } from 'zod'
import type { Chapter } from '@prototype/src/features/quran/quran-api'

const database = import.meta.env.STORYBOOK_PROTOTYPE_BASE_URL
  ? 'recitation-library-demo'
  : 'recitation-library'
const store = createStore(database, 'links')
const link = z.object({
  id: z.uuid(),
  url: z.url({ protocol: /^https$/, error: 'Enter an HTTPS link.' }),
  reciter: z.string().trim(),
  start: z.string().regex(/^\d*$/, 'Enter whole seconds.'),
  surah: z.int().positive(),
  first: z.int().positive(),
  last: z.int().positive(),
})

export type Link = z.infer<typeof link>

function isYouTube(url: string) {
  return [
    'youtu.be',
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
  ].includes(new URL(url).hostname)
}

export function getLinkSchema(chapters: readonly Chapter[]) {
  return link.superRefine((item, context) => {
    const chapter = chapters.find(({ id }) => id === item.surah)

    if (item.start && URL.canParse(item.url) && !isYouTube(item.url))
      context.addIssue({
        code: 'custom',
        message:
          'Only YouTube links support a start time. Clear the seconds to save this bookmark.',
      })

    if (!chapter)
      return context.addIssue({
        code: 'custom',
        message: 'Choose a valid surah.',
      })

    if (item.last > chapter.verses || item.first > chapter.verses)
      return context.addIssue({
        code: 'custom',
        message: `Enter aayahs from 1 to ${chapter.verses}.`,
      })

    if (item.first > item.last)
      context.addIssue({
        code: 'custom',
        message: `Last aayah must be at least ${item.first}.`,
      })
  })
}

export function getBackupSchema(chapters: readonly Chapter[]) {
  return z.object({
    version: z.literal(1),
    links: z
      .array(getLinkSchema(chapters))
      .refine(
        (items) => new Set(items.map((item) => item.id)).size === items.length,
        'Duplicate link identifier.',
      ),
  })
}

export function getSource(item: Link) {
  const url = new URL(item.url)

  if (item.start) {
    url.searchParams.delete('start')
    url.searchParams.set('t', `${item.start}s`)
  }

  return url.href
}

export async function loadLinks(chapters: readonly Chapter[]) {
  const data = await get<unknown>('index', store)

  return data === undefined ? [] : getBackupSchema(chapters).parse(data).links
}

function buildBackup(links: readonly Link[]) {
  return JSON.stringify({ version: 1, links })
}

export async function checkRecovery(chapters: readonly Chapter[]) {
  const sample = {
    id: crypto.randomUUID(),
    url: 'https://example.org/sample',
    reciter: 'Test',
    start: '',
    surah: 1,
    first: 1,
    last: 1,
  }
  const backup = buildBackup([sample])
  const restored = getBackupSchema(chapters).parse(JSON.parse(backup))
  const persistent = await navigator.storage?.persist?.().catch(() => false)

  try {
    await set(sample.id, restored, store)
    const read = getBackupSchema(chapters).parse(await get(sample.id, store))

    if (buildBackup(read.links) !== backup) throw new Error('Recovery failed')
  } finally {
    await del(sample.id, store)
  }

  return persistent
}

export async function saveLinks(
  previous: readonly Link[],
  links: readonly Link[],
) {
  const backup = buildBackup(links)
  const space = await navigator.storage?.estimate?.()

  if (
    space?.quota !== undefined &&
    space.usage !== undefined &&
    space.quota - space.usage < new Blob([backup]).size
  )
    throw new DOMException('Insufficient space', 'QuotaExceededError')

  await update<unknown>(
    'index',
    (current) => {
      if (
        JSON.stringify(current ?? { version: 1, links: [] }) !==
        buildBackup(previous)
      )
        throw new Error('Library changed')

      return { version: 1, links }
    },
    store,
  )
}

export function exportLinks(links: readonly Link[]) {
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(
    new Blob([buildBackup(links)], { type: 'application/json' }),
  )
  anchor.download = 'recitations.json'
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(anchor.href), 60000)
}
