import { z } from 'zod'
import {
  COVERAGE_PAGE_SIZE,
  CoverageAnalysisKeySchema,
  CoverageOccurrenceSchema,
  type CoverageDictionaryStatus,
  type CoverageLookupRequest,
  type CoverageLookupResponse,
} from '../../../packages/api-contracts/src/quran-coverage.ts'
import { selectEntries } from './dictionary-index.ts'

export const CoverageIndexSchema = z.object({
  revision: z.string().min(1),
  words: z.record(
    z.string(),
    z.array(
      CoverageOccurrenceSchema.extend({
        analyses: z.array(CoverageAnalysisKeySchema),
      }),
    ),
  ),
  roots: z.record(z.string(), z.number().int().positive()),
})
export type CoverageIndex = z.infer<typeof CoverageIndexSchema>
type DictionaryKeys = Parameters<typeof selectEntries>[0]
type LoadDictionary = (
  signal: AbortSignal,
) => Promise<Parameters<typeof selectEntries>[1]>

export class InvalidCoverageCursor extends Error {}

export function wordComparisonKey(value: string) {
  return value
    .normalize('NFC')
    .replace(/[\u0640\u064B-\u0652]/gu, '')
    .trim()
    .replace(/\s+/gu, ' ')
}

async function loadDictionaryEvidence(
  load: LoadDictionary,
  signal: AbortSignal,
): Promise<(keys: DictionaryKeys) => CoverageDictionaryStatus> {
  const index = await load(signal).catch(() => null)
  return (keys) => {
    if (!keys.root && !keys.lemma) return { status: 'no_key' }
    if (!index) return { status: 'temporarily_unavailable' }
    const { ids, match } = selectEntries(keys, index)
    return match && ids.length > 0
      ? { status: 'indexed', count: ids.length, basis: match.kind }
      : { status: 'missing' }
  }
}

async function wordPage(index: CoverageIndex, query: string, cursor?: string) {
  const key = wordComparisonKey(query)
  const matches = index.words[key] ?? []
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(key),
  )
  const binding = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  const offset = cursor ? Number(cursor.split('.')[1]) : 0
  const cursorAt = (position: number) =>
    `${index.revision}.${position}.${binding}`
  if (
    cursor &&
    (!Number.isSafeInteger(offset) ||
      offset <= 0 ||
      offset >= matches.length ||
      offset % COVERAGE_PAGE_SIZE !== 0 ||
      cursor !== cursorAt(offset))
  )
    throw new InvalidCoverageCursor()
  const next = offset + COVERAGE_PAGE_SIZE
  return {
    matches: matches.slice(offset, next),
    total: matches.length,
    nextCursor: next < matches.length ? cursorAt(next) : null,
  }
}

export function createCoverageLookup(
  loadIndex: (signal: AbortSignal) => Promise<CoverageIndex>,
  dictionaries: { lane: LoadDictionary; mufradat: LoadDictionary },
) {
  return async (
    input: CoverageLookupRequest,
    signal: AbortSignal,
  ): Promise<CoverageLookupResponse> => {
    const index = await loadIndex(signal)
    const [lane, mufradat] = await Promise.all([
      loadDictionaryEvidence(dictionaries.lane, signal),
      loadDictionaryEvidence(dictionaries.mufradat, signal),
    ])
    signal.throwIfAborted()
    if (input.mode === 'root') {
      const root = input.query.normalize('NFC')
      return {
        mode: 'root',
        root,
        total: index.roots[root] ?? 0,
        lane: lane({ root }),
        mufradat: mufradat({ root }),
      }
    }

    const page = await wordPage(index, input.query, input.cursor)
    const occurrences = page.matches.map((word) => ({
      ...word,
      analyses: word.analyses.map((analysis) => {
        const keys = {
          root: analysis.root ?? undefined,
          lemma: analysis.lemma ?? undefined,
        }
        return { ...analysis, lane: lane(keys), mufradat: mufradat(keys) }
      }),
    }))
    return {
      mode: 'word',
      total: page.total,
      occurrences,
      nextCursor: page.nextCursor,
    }
  }
}
