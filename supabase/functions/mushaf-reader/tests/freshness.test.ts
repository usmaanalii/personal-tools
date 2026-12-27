import { HttpResponse, http } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../../tests/server.ts'
import { readMushafSyncAgeHours } from '../freshness.ts'

it('rejects a full-edition publication as 120 hours old at the five-day threshold', async () => {
  const database = { url: 'https://database.example', serviceKey: 'test-key' }
  server.use(
    http.get(`${database.url}/rest/v1/quran_mushaf_edition`, ({ request }) => {
      if (
        new URL(request.url).searchParams.get('select') !==
        'last_synced_at,unpublished'
      )
        return new HttpResponse(null, { status: 400 })

      return HttpResponse.json({
        last_synced_at: '2026-12-18T04:37:00+00:00',
        unpublished: [],
      })
    }),
  )

  const age = readMushafSyncAgeHours(
    database,
    Date.parse('2026-12-23T04:37:00Z'),
  )

  await expect(age).rejects.toThrow(/120 hours old/)
})

it('returns the age of a current publication', async () => {
  const database = { url: 'https://database.example', serviceKey: 'test-key' }
  server.use(
    http.get(`${database.url}/rest/v1/quran_mushaf_edition`, () =>
      HttpResponse.json({
        last_synced_at: '2026-12-18T05:37:00+00:00',
        unpublished: [],
      }),
    ),
  )

  const age = await readMushafSyncAgeHours(
    database,
    Date.parse('2026-12-23T04:37:00Z'),
  )

  expect(age).toBe(119)
})
