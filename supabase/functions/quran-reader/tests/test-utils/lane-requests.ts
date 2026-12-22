import { createQuranHandler } from '../../handler.ts'

export const origin = 'https://usmaanalii.github.io'

export function createHandler(
  overrides: Partial<Parameters<typeof createQuranHandler>[0]> = {},
) {
  return createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: 'prelive',
    origins: [origin],
    ...overrides,
  })
}

export function buildLaneRequest(
  query = 'root=%D8%B3%D9%85%D9%88&lemma=%D9%B1%D8%B3%D9%92%D9%85',
) {
  return new Request(
    `https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?${query}`,
    { headers: { Origin: origin } },
  )
}
