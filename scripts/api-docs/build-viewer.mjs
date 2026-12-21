import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const generator = fileURLToPath(new URL('./generate.mts', import.meta.url))

export async function buildViewer(args) {
  const spec = execFileSync(process.execPath, [generator, ...args])
  const output =
    args[0] === 'pages'
      ? resolve('apps/prototype/dist/api-docs')
      : resolve('dist/openapi-local', args[0], 'api-docs')
  const scalar = import.meta.resolve('@scalar/api-reference')

  await mkdir(output, { recursive: true })
  await Promise.all([
    copyFile(
      new URL('./index.html', import.meta.url),
      join(output, 'index.html'),
    ),
    copyFile(
      new URL('./viewer.js', import.meta.url),
      join(output, 'viewer.js'),
    ),
    copyFile(
      new URL('./browser/standalone.js', scalar),
      join(output, 'scalar.js'),
    ),
    copyFile(new URL('../LICENSE', scalar), join(output, 'scalar.LICENSE')),
    writeFile(join(output, 'openapi.json'), spec),
  ])

  return output
}

if (import.meta.main) {
  console.log(await buildViewer(process.argv.slice(2)))
}
