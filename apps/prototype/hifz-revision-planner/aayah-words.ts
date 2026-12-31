import { useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import {
  getAayahReference,
  getRangePages,
} from '../src/features/study/study-mushaf-location'
import type { Entry } from './enrolment'

export function useAayahWords(edition: Entry['edition'], aayah: string) {
  const client = useAccountQueryClient()
  return useQuery(
    {
      queryKey: ['hifz-aayah', edition, aayah],
      queryFn: async ({ signal }) => {
        const source = createEditionSource(edition)
        const [surah, verse] = aayah.split(':')
        const location = [Number(surah), Number(verse)] as const
        const pages = await getRangePages(source, location, location, signal)
        const tokens = await Promise.all(
          pages.map((page) => source.loadWords(page, { signal })),
        )
        return tokens
          .flat()
          .filter(({ ref }) => ref && getAayahReference(ref) === aayah)
      },
      staleTime: Infinity,
      retry: false,
    },
    client,
  )
}
