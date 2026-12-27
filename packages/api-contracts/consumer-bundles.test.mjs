import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'

const reader =
  "export { VersePageQuerySchema, VersePageSchema } from '@scratch-pages/api-contracts/quran-reading'"
const learning =
  "export { VocabularyBatchRequestSchema, VocabularyStatusResponseSchema } from '@scratch-pages/api-contracts/quran-vocabulary'"
const explorer =
  "export { TranslationSchema, ExplorerSourcesSchema } from '@scratch-pages/api-contracts/quran-explorer'"
const combined = [
  explorer,
  reader,
  learning,
  "export { occurrenceKey } from '@scratch-pages/api-contracts/quran-reading'",
].join('\n')

function buildConsumer(contents) {
  return build({
    absWorkingDir: import.meta.dirname,
    stdin: { contents, resolveDir: import.meta.dirname },
    bundle: true,
    format: 'esm',
    metafile: true,
    minify: true,
    write: false,
  })
}

const explorerEntry = 'src/quran-explorer.ts'
const readingEntry = 'src/quran-reading.ts'
const learningEntry = 'src/quran-vocabulary.ts'

for (const [name, source, entries] of [
  ['Reader', reader, [readingEntry]],
  ['Learning', learning, [learningEntry]],
  ['Explorer', explorer, [explorerEntry]],
  ['Combined', combined, [readingEntry, learningEntry, explorerEntry]],
]) {
  test(`${name} loads only the selected contracts and Zod`, async (t) => {
    const { metafile, outputFiles } = await buildConsumer(source)
    const bytes = gzipSync(outputFiles[0].contents).length
    const inputs = Object.keys(metafile.inputs).filter(
      (path) => path !== '<stdin>' && !path.includes('node_modules/zod/'),
    )

    t.diagnostic(`${name} uses ${bytes} bytes gzipped`)

    assert.deepEqual(new Set(inputs), new Set(entries))
  })
}
