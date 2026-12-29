import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '@prototype/src/test-server'
import { checkDownload, release } from './download'

const files = [
  { rfilename: 'onnx/model_int8.onnx', size: 173847393 },
  { rfilename: 'onnx/fb.bin', size: 82240 },
  { rfilename: 'vocab.json', size: 402 },
]
function serveRelease(license: string, siblings = files) {
  server.use(
    http.get(
      'https://huggingface.co/api/models/mrmuminov/quran-fastconformer-ctc-ar/revision/:revision',
      ({ params }) =>
        HttpResponse.json({
          sha: params['revision'],
          cardData: { license },
          siblings,
        }),
    ),
    http.get('*/recitation-trial/sizes.json', () =>
      HttpResponse.json({ worker: 2300000, wasm: 14848852 }),
    ),
  )
}

it('quotes all five pinned files before downloading any models', async () => {
  serveRelease('cc-by-4.0')
  const quote = await checkDownload(new AbortController().signal)

  expect(quote.bytes).toBe(191078887)
  expect(quote.files.map((f) => f.url)).toContain(
    'https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar/resolve/' +
      release +
      '/onnx/model_int8.onnx',
  )
})

it('withholds consent when the licence cannot be confirmed', async () => {
  serveRelease('unknown')
  await expect(checkDownload(new AbortController().signal)).rejects.toThrow()
})

it('withholds consent when the pinned vocabulary is missing', async () => {
  serveRelease('cc-by-4.0', files.slice(0, 2))
  await expect(checkDownload(new AbortController().signal)).rejects.toThrow()
})
