import { buildOpenApiDocument } from './document.mts'

const [scope, ...extra] = process.argv.slice(2)
const [revision] = extra
const validPages =
  scope === 'pages' && extra.length === 1 && /^[a-f0-9]{40}$/.test(revision)
const validLocal =
  (scope === 'full' || scope === 'public-candidate') && extra.length === 0

if (!validPages && !validLocal) {
  console.error(
    'Usage: pnpm --silent api:spec <full | public-candidate | pages <revision>>',
  )
  process.exit(1)
}

const document = buildOpenApiDocument(scope, revision)

process.stdout.write(`${JSON.stringify(document, null, 2)}\n`)
