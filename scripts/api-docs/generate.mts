import { buildOpenApiDocument, selectOperations } from './document.mts'

const [scope, ...extra] = process.argv.slice(2)
const [option, ...operationIds] = extra
const validPages =
  scope === 'pages' && extra.length === 1 && /^[a-f0-9]{40}$/.test(option)
const validLocal =
  (scope === 'full' || scope === 'public-candidate') &&
  (extra.length === 0 || (option === '--only' && operationIds.length > 0))

if (!validPages && !validLocal) {
  console.error(
    'Usage: pnpm --silent api:spec <full | public-candidate> [--only <operationId> ...] or pages <revision>',
  )
  process.exit(1)
}

const catalogue = buildOpenApiDocument(scope, validPages ? option : undefined)
const document = operationIds.length
  ? selectOperations(catalogue, operationIds)
  : catalogue

if ('missing' in document) {
  console.error(`Unknown operation in ${scope}: ${document.missing}`)
  process.exit(1)
}

process.stdout.write(`${JSON.stringify(document, null, 2)}\n`)
