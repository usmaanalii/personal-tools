import { http } from 'msw'
import { beforeEach, expect, it } from 'vitest'
import { server } from '../src/test-server'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import sample from './test-utils/qaf-v2.json'
import { createReviewDemo } from './test-utils/review-demo'

beforeEach(() => {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
})

function buildRequest(
  token = 'tool-a',
  body: unknown = {
    ...sample,
    conversations: sample.conversations.slice(0, 1),
  },
) {
  return new Request('https://review.example/pending', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
}

it('previews the submitted answer only in pending imports until the learner confirms it once across retries', async () => {
  const demo = createReviewDemo()
  const learner = demo.review('session-a')

  const response = await demo.submit(buildRequest())
  const retry = await demo.submit(buildRequest())

  expect(response.status).toBe(201)
  expect(retry.status).toBe(200)
  expect(learner.pending()).toHaveLength(1)
  expect(learner.library()).toEqual([])
  const [preview] = learner.pending()
  expect(preview?.question).toBe('كيف أراجع البداية؟')
  expect(
    preview?.capture_details?.qaf_layout?.blocks.map((block) => block.kind),
  ).toEqual(['heading', 'timeline', 'heading', 'table'])

  if (!preview) throw new Error('Expected a pending answer')

  learner.confirm(preview.id)
  await demo.submit(buildRequest())

  expect(learner.pending()).toEqual([])
  expect(learner.library()).toEqual([preview])
})

it('denies invalid credentials and cross-account decisions and discards only the signed-in learner’s copy', async () => {
  const demo = createReviewDemo()

  expect((await demo.submit(buildRequest('unknown'))).status).toBe(401)
  expect(() => demo.review('tool-a')).toThrow('Unauthorised')
  const first = demo.review('session-a')
  const second = demo.review('session-b')
  expect(first.pending()).toEqual([])
  await demo.submit(buildRequest('tool-a'))
  const [preview] = first.pending()

  if (!preview) throw new Error('Expected a pending answer')

  expect(second.pending()).toEqual([])
  expect(() => second.confirm(preview.id)).toThrow('Missing pending answer')
  expect(() => second.discard(preview.id)).toThrow('Missing pending answer')
  await demo.submit(buildRequest('tool-b'))
  first.discard(preview.id)
  second.confirm(preview.id)

  expect(first.pending()).toEqual([])
  expect(first.library()).toEqual([])
  expect(second.library().map((row) => row.id)).toEqual([preview.id])
})

it('rejects history batches, embedded files, wrong projects and submissions over 64 KiB before queuing', async () => {
  const demo = createReviewDemo()
  const [chat] = sample.conversations
  const [turn] = chat?.turns ?? []
  const withFile = {
    ...sample,
    conversations: [
      {
        ...chat,
        turns: [
          {
            ...turn,
            blocks: [
              {
                kind: 'image',
                origin: 'original',
                description: 'مثال',
                label: 'رسم',
                attachment: 'data:image/png;base64,YQ==',
              },
            ],
          },
        ],
      },
    ],
  }

  expect((await demo.submit(buildRequest('tool-a', sample))).status).toBe(400)
  expect((await demo.submit(buildRequest('tool-a', withFile))).status).toBe(400)
  expect(
    (
      await demo.submit(
        buildRequest('tool-a', {
          ...sample,
          project: 'Other',
          conversations: [chat],
        }),
      )
    ).status,
  ).toBe(400)
  expect(
    (await demo.submit(buildRequest('tool-a', 'س'.repeat(33000)))).status,
  ).toBe(413)
  expect(demo.review('session-a').pending()).toEqual([])
})
