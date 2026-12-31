import { http, HttpResponse } from 'msw'
import {
  StudySchema,
  type StudyQuery,
} from '@scratch-pages/api-contracts/quran-explorer'
import { server } from '../../../test-server'

export const study =
  '*/functions/v1/quran-reader/v3/quran-com-content-explorer/study'

export function buildStudy({ ayah, view }: StudyQuery) {
  const translation = view === '20'

  return StudySchema.parse({
    ayah,
    view,
    environment: 'production',
    path: 'study',
    items: [
      translation
        ? {
            id: view,
            lang: 'en',
            title: 'Saheeh International',
            text: `Translation for ${ayah}`,
            notes: [{ id: 1, text: 'Translator note' }],
          }
        : {
            id: view,
            lang: 'ar',
            title: 'ابن كثير',
            text: `تفسير ${ayah}`,
            from: '1:1',
            to: '1:7',
          },
    ],
  })
}

export function serveOpeningStudy() {
  server.use(
    http.get(study, ({ request }) => {
      const params = new URL(request.url).searchParams
      const view = params.get('view')

      if (params.get('ayah') !== '1:1' || (view !== '20' && view !== '14'))
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json(buildStudy({ ayah: '1:1', view }))
    }),
  )
}
