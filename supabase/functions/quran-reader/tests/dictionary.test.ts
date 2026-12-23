import { readDocumentedJson } from '../../tests/openapi.ts'
import { expect, it } from 'vitest'
import { LaneCollectionSchema } from '../../../../packages/api-contracts/src/quran-lane.ts'
import { createBundledLaneReader } from '../bundled-lane.ts'
import {
  buildLaneRequest,
  createHandler,
  origin,
} from './test-utils/lane-requests'

function buildLaneReaderWithPage(
  page: ReturnType<typeof createBundledLaneReader>['page'],
) {
  return {
    ...createBundledLaneReader(async () => {
      throw new Error('Unexpected bundled data read')
    }),
    page,
  }
}

it('returns the matching Lane entry with CORS and no-store headers', async () => {
  const handler = createHandler({
    lane: buildLaneReaderWithPage(async (query) => {
      expect(query).toEqual({ root: 'سمو', lemma: 'ٱسْم' })
      return {
        entryIds: ['n20831'],
        revision: 'a'.repeat(64),
        nextCursor: null,
        entries: [
          {
            id: 'n20831',
            entry: {
              id: 'n20831',
              headword: 'اِسْمٌ',
              root: 'سمو',
              file: 'us0.xml',
              sourceUrl:
                'https://github.com/alpheios-project/lan/blob/7dd04e1182c13a4b0883978867d2a3b04616542a/db/lexica/ara/lan/us0.xml',
              blocks: [
                {
                  kind: 'text',
                  label: '',
                  runs: [
                    {
                      text: 'The name of a thing.',
                      lang: null,
                      emphasis: false,
                    },
                  ],
                },
              ],
            },
          },
        ],
      }
    }),
  })
  const request = buildLaneRequest()
  const response = await handler(request)
  expect(response.status).toBe(200)
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(
    LaneCollectionSchema.parse(await readDocumentedJson(request, response))
      .items[0],
  ).toMatchObject({ headword: 'اِسْمٌ' })
})

it.each([
  {
    reason: 'the root has 15 characters',
    query: `root=${'ر'.repeat(15)}`,
    status: 200,
  },
  {
    reason: 'the root reaches its 16-character limit',
    query: `root=${'ر'.repeat(16)}`,
    status: 200,
  },
  {
    reason: 'the root exceeds 16 characters',
    query: `root=${'ر'.repeat(17)}`,
    status: 400,
  },
  {
    reason: 'the lemma has 79 characters',
    query: `lemma=${'ر'.repeat(79)}`,
    status: 200,
  },
  {
    reason: 'the lemma reaches its 80-character limit',
    query: `lemma=${'ر'.repeat(80)}`,
    status: 200,
  },
  {
    reason: 'the lemma exceeds 80 characters',
    query: `lemma=${'ر'.repeat(81)}`,
    status: 400,
  },
  { reason: 'no dictionary term is supplied', query: '', status: 400 },
  { reason: 'the root is empty', query: 'root=', status: 400 },
  { reason: 'the lemma is empty', query: 'lemma=', status: 400 },
  {
    reason: 'the root parameter is repeated',
    query: 'root=سمو&root=رحم',
    status: 400,
  },
  {
    reason: 'surface matching is requested',
    query: 'lemma=ٱسْم&surface=بسم',
    status: 400,
  },
  {
    reason: 'an external URL is supplied',
    query: 'url=https://untrusted.example',
    status: 400,
  },
])('returns HTTP $status when $reason', async ({ query, status }) => {
  const page = {
    entries: [],
    entryIds: [],
    revision: 'a'.repeat(64),
    nextCursor: null,
  }
  const handler = createHandler({
    lane: buildLaneReaderWithPage(async () => page),
  })
  const response = await handler(buildLaneRequest(query))
  expect(response.status).toBe(status)
  expect(await response.json()).toMatchObject(
    status === 200
      ? { status: 'missing', items: [], nextCursor: null }
      : { code: 'INVALID_QUERY' },
  )
})

it.each([
  {
    reason: 'the origin is untrusted',
    method: 'GET',
    requestOrigin: 'https://untrusted.example',
    status: 403,
  },
  {
    reason: 'the client sends POST to a read-only route',
    method: 'POST',
    requestOrigin: origin,
    status: 405,
  },
])(
  'returns HTTP $status for a dictionary request when $reason',
  async ({ method, requestOrigin, status }) => {
    const response = await createHandler()(
      new Request(buildLaneRequest().url, {
        method,
        headers: { Origin: requestOrigin },
      }),
    )

    expect(response.status).toBe(status)
  },
)

it('allows a dictionary preflight from a trusted origin', async () => {
  const response = await createHandler()(
    new Request(buildLaneRequest().url, {
      method: 'OPTIONS',
      headers: { Origin: origin },
    }),
  )

  expect(response.status).toBe(204)
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  expect(response.headers.get('Access-Control-Allow-Methods')).toBe(
    'GET, OPTIONS',
  )
})

it('returns 503 with a generic error when Lane data cannot be read', async () => {
  const handler = createHandler({
    lane: createBundledLaneReader(async () => {
      throw new Error('Private server filename')
    }),
  })
  const response = await handler(buildLaneRequest())
  expect(response.status).toBe(503)
  expect(await response.json()).toMatchObject({
    code: 'CONTENT_UNAVAILABLE',
  })
})
