import { http, HttpResponse } from 'msw'
import { VersesResponseSchema } from '@scratch-pages/api-contracts/quran-reading'
import {
  buildVersePageFixture,
  chapters,
  alFatihah,
} from './features/quran/quran-fixtures.test-data'
import { setupServer } from 'msw/node'
import { getSupabaseConfig } from './app/supabase-config'

const config = getSupabaseConfig()
if (!config) throw new Error('Supabase test configuration is missing.')

export const searchEndpoint = `${config.supabaseUrl}/functions/v1/quran-reader/v3/search`

export const chapterCatalogueEndpoint = `${config.supabaseUrl}/functions/v1/quran-reader/v3/chapters`

export function mockVersePage(
  respond: (input: {
    request: Request
    params: { chapter: string }
  }) => Response | undefined | Promise<Response | undefined>,
) {
  return http.get<{ chapter: string }>(
    `${config?.supabaseUrl}/functions/v1/quran-reader/v3/chapters/:chapter/verses`,
    async ({ request, params }) => {
      const response = await respond({ request, params })
      if (!response?.ok) return response

      const page = VersesResponseSchema.parse(await response.json())

      return HttpResponse.json(
        buildVersePageFixture(Number(params.chapter), page),
      )
    },
  )
}

export const server = setupServer(
  http.get(
    `${chapterCatalogueEndpoint}/:chapter/verses/:verse/words/:position`,
    ({ request }) => {
      if (
        new URL(request.url).searchParams.get('include') !==
        'grammar,lane,mufradat'
      )
        return

      return new HttpResponse(null, { status: 503 })
    },
  ),
  http.get(chapterCatalogueEndpoint, () =>
    HttpResponse.json({ items: chapters }),
  ),
  mockVersePage(({ params: { chapter } }) => {
    const verses =
      chapter === '1'
        ? alFatihah
        : [
            {
              number: 1,
              arabic: 'نص للاختبار',
              translation: `Test translation for chapter ${chapter}.`,
            },
          ]
    return HttpResponse.json({
      verses: verses.map((verse) => ({
        number: verse.number,
        arabic: verse.arabic,
        translationHtml: verse.translation,
      })),
      translationName: 'Dr. Mustafa Khattab, The Clear Quran',
      nextPage: null,
    })
  }),
)
