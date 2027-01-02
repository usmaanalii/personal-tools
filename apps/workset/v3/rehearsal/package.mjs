import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = fileURLToPath(new URL('../../', import.meta.url))
const out = resolve(process.argv[2])
const hosted = resolve(root, 'v3/rehearsal/hosted.ts')

async function write(path, body) {
  const target = resolve(out, path)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, body)
}

async function bundle(path, entrySource) {
  const entry = resolve(root, 'qa-entry.js')
  const result = await build({
    root,
    configFile: false,
    logLevel: 'error',
    plugins: [
      {
        name: 'workset-qa',
        resolveId(id) {
          if (id === entry) return entry
        },
        load(id) {
          if (id === entry) return entrySource
        },
      },
    ],
    build: {
      lib: { entry, formats: ['es'] },
      target: 'es2022',
      write: false,
    },
  })
  const chunks = (Array.isArray(result) ? result[0] : result).output

  if (chunks.length !== 1 || !chunks[0].isEntry)
    throw new Error('Expected one QA server module')

  await write(path, chunks[0].code)
}

const client = await build({
  root,
  mode: 'workset-rehearsal',
  base: '/workset/',
  logLevel: 'error',
  define: { 'import.meta.env.WORKSET_HOSTED_QA': 'true' },
  build: { write: false },
})
const files = {}

for (const chunk of client.output) {
  const name = chunk.fileName
  const body = chunk.type === 'chunk' ? chunk.code : chunk.source

  if (!/^(index\.html|offline\.js|assets\/[\w-]+\.(js|css))$/.test(name))
    throw new Error('Unexpected QA asset: ' + name)

  await write('preview/workset/' + name, body)
  files[name === 'index.html' ? '/workset/' : '/workset/' + name] =
    Buffer.from(body).toString()
}

await bundle(
  'site/worker/index.js',
  'import {createQaSite} from ' +
    JSON.stringify(hosted) +
    ';export default createQaSite(' +
    JSON.stringify(files) +
    ')',
)
await bundle(
  'preview/api/rehearsal.mjs',
  'import {syncQaPreview} from ' +
    JSON.stringify(hosted) +
    ';export default {fetch(request){return syncQaPreview(request,process.env)}}',
)
