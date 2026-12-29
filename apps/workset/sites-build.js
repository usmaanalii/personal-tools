import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const [, , input, output] = process.argv
if (!input || !output || resolve(input) === resolve(output))
  throw new Error(
    'Use node sites-build.js <standalone.html> <dist/server/index.js>',
  )

const html = await readFile(input, 'utf8')
if (
  !html.includes('</head>') ||
  !html.includes('id="app"') ||
  html.includes('<meta name="workset-sync"')
)
  throw new Error('Expected a standalone Workset HTML file.')

// Use an in-memory entry so the historical archive never enters the source tree.
const worker = fileURLToPath(new URL('./worker.ts', import.meta.url))
const entry = fileURLToPath(new URL('./workset-site.js', import.meta.url))
const result = await build({
  configFile: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'workset-site',
      enforce: 'pre',
      resolveId(id) {
        if (id === entry) return id
      },
      load(id) {
        if (id === entry)
          return `import { createWorker } from ${JSON.stringify(worker)}
        export default createWorker(${JSON.stringify(html)})`
      },
    },
  ],
  build: {
    lib: { entry, formats: ['es'], fileName: 'index' },
    write: false,
    target: 'es2022',
    minify: false,
  },
})
const chunks = (Array.isArray(result) ? result[0] : result).output
if (chunks.length !== 1 || !chunks[0].isEntry)
  throw new Error('Expected a single Workset Worker module.')
await mkdir(dirname(output), { recursive: true })
await writeFile(output, chunks[0].code, { mode: 0o600 })
