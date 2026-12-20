import type { WordGrammar } from '@scratch-pages/api-contracts/quran-reading'
import type { VocabularyLibraryEntry } from '@scratch-pages/api-contracts/quran-vocabulary'
import { useEffect, useState } from 'react'
import { getWordGrammar } from '../../src/features/quran/quran-api'

export type GrammarType = 'noun' | 'verb' | 'particle'

export function getGrammarType(value: string | null): GrammarType | undefined {
  if (value === 'noun' || value === 'verb' || value === 'particle') return value
}

const nounTags = /(?:noun|adjective|adverb)$/i
const particleTags = /(?:particle|preposition|conjunction|determiner| lam)$/i

export function matchesGrammar(grammar: WordGrammar, type: GrammarType) {
  if (grammar?.status !== 'available') return false

  return grammar.segments.some(({ partOfSpeech }) => {
    if (type === 'noun') return nounTags.test(partOfSpeech)
    if (type === 'verb') return partOfSpeech === 'Verb'

    return particleTags.test(partOfSpeech)
  })
}

const requestConcurrency = 6

export function getRoots(grammar: WordGrammar | undefined) {
  if (grammar?.status !== 'available') return []

  return [
    ...new Set(grammar.segments.flatMap(({ root }) => (root ? [root] : []))),
  ]
}

const rootOrder = new Intl.Collator('ar')

export function getRootGroups(
  entries: readonly VocabularyLibraryEntry[],
  grammar: ReadonlyMap<string, WordGrammar>,
) {
  const roots = new Map<string, VocabularyLibraryEntry[]>()
  const noRoot: VocabularyLibraryEntry[] = []
  const unavailable: VocabularyLibraryEntry[] = []

  for (const entry of entries) {
    const annotation = grammar.get(entry.occurrence)
    const entryRoots = getRoots(annotation)

    if (!annotation || annotation.status === 'temporarily_unavailable') {
      unavailable.push(entry)
      continue
    }
    if (entryRoots.length === 0) {
      noRoot.push(entry)
      continue
    }

    for (const root of entryRoots) {
      const group = roots.get(root) ?? []
      group.push(entry)
      roots.set(root, group)
    }
  }

  return [
    ...[...roots.entries()]
      .sort(([first], [second]) => rootOrder.compare(first, second))
      .map(([label, entries]) => ({ label, entries, arabic: true })),
    { label: 'No verified root', entries: noRoot, arabic: false },
    {
      label: 'Annotations temporarily unavailable',
      entries: unavailable,
      arabic: false,
    },
  ].filter(({ entries }) => entries.length)
}

async function loadGrammar(
  entries: readonly VocabularyLibraryEntry[],
  signal: AbortSignal,
  readGrammar: typeof getWordGrammar,
) {
  const results = new Map<string, WordGrammar>()

  for (let start = 0; start < entries.length; start += requestConcurrency) {
    if (signal.aborted) break
    const batch = await Promise.all(
      entries
        .slice(start, start + requestConcurrency)
        .map(async ({ occurrence }) => {
          const [chapter = 0, verse = 0, position = 0] = occurrence
            .split(':')
            .map(Number)
          const grammar = await readGrammar(
            { chapter, verse, position },
            signal,
          ).catch((): WordGrammar => ({ status: 'temporarily_unavailable' }))

          return [occurrence, grammar] as const
        }),
    )

    batch.forEach(([occurrence, grammar]) => {
      results.set(occurrence, grammar)
    })
  }

  return results
}

export function useLibraryGrammar(
  entries: readonly VocabularyLibraryEntry[],
  enabled: boolean,
  readGrammar = getWordGrammar,
) {
  const [loaded, setLoaded] = useState<{
    entries: readonly VocabularyLibraryEntry[]
    byOccurrence: ReadonlyMap<string, WordGrammar>
  }>()

  useEffect(() => {
    if (!enabled) {
      setLoaded(undefined)
      return
    }

    const request = new AbortController()

    void loadGrammar(entries, request.signal, readGrammar).then(
      (byOccurrence) => {
        if (!request.signal.aborted) setLoaded({ entries, byOccurrence })
      },
    )

    return () => request.abort()
  }, [entries, enabled, readGrammar])

  return enabled && loaded?.entries === entries
    ? loaded.byOccurrence
    : undefined
}
