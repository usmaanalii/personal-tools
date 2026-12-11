import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { getSupabaseConfig } from './app/supabase-config'
import {
  chapters,
  alFatihah,
} from './prototypes/quran/quran-fixtures.test-data'
const config = getSupabaseConfig()
if (!config) throw new Error('Supabase test configuration is missing.')

export const quranEndpoint = `${config.supabaseUrl}/functions/v1/quran/v2`
export const helloEndpoint = `${config.supabaseUrl}/functions/v1/hello`

export const server = setupServer(
  http.get(`${quranEndpoint}/chapters`, () => HttpResponse.json({ chapters })),
  http.get(`${quranEndpoint}/verses`, ({ request }) => {
    const chapter = new URL(request.url).searchParams.get('chapter')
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
  http.get(helloEndpoint, () =>
    HttpResponse.json({ message: 'Hello from Supabase!', ok: true }),
  ),
)
