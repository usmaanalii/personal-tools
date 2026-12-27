import type { VocabularyStatusResponse } from '@scratch-pages/api-contracts/quran-vocabulary'

type Status = VocabularyStatusResponse['items'][number]['status']

export function getPageCoverage(statuses: readonly Status[]) {
  const known = statuses.filter((status) => status === 'known').length
  const unverified = statuses.filter((status) => status === 'unresolved').length

  if (statuses.length === unverified) return undefined

  return {
    percent: Math.round((known / statuses.length) * 100),
    known,
    verified: statuses.length - unverified,
    unverified,
  }
}
