import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { parseGymHeroCsv } from './data.js'

const { values } = parseArgs({
  options: { csv: { type: 'string' }, out: { type: 'string' } },
})
if (values.csv && !values.out)
  throw new Error('Provide an explicit output path for the private file.')

const appDirectory = new URL('./', import.meta.url)
const dist = new URL('./dist/', appDirectory)
let html = await readFile(new URL('index.html', dist), 'utf8')
const script = html.match(
  /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/u,
)
const style = html.match(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/u)
if (!script || !style)
  throw new Error('The built HTML is missing its JavaScript or CSS entry.')

const [js, css] = await Promise.all([
  readFile(new URL(script[1], dist), 'utf8'),
  readFile(new URL(style[1], dist), 'utf8'),
])
html = html.replace(script[0], '')
html = html.replace(style[0], () => `<style>${css}</style>`)
let seed = ''
if (values.csv) {
  const csv = await readFile(resolve(values.csv), 'utf8')
  parseGymHeroCsv(csv)
  const json = JSON.stringify(csv).replaceAll('<', '\\u003c')
  seed = `<script type="application/json" id="workset-seed">${json}</script>`
}
html = html.replace(
  '</body>',
  () =>
    `${seed}<script type="module">${js.replace(/<\/script/giu, '<\\/script')}</script></body>`,
)
const output = values.out ? resolve(values.out) : new URL('workset.html', dist)
await writeFile(output, html, { encoding: 'utf8', mode: 0o600 })
console.log(`Standalone prototype written to ${output}`)
