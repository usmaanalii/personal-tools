import assert from 'node:assert/strict'
import { createAjv } from '@redocly/openapi-core'
import { buildOpenApiDocument } from '../../../scripts/api-docs/document.mts'

const document = buildOpenApiDocument('full')
const ajv = createAjv('2020')

export function getDocumentedOperation(request: Request) {
  const { pathname } = new URL(request.url)
  const method = request.method.toLowerCase()
  assert.ok(
    method === 'get' || method === 'post' || method === 'put',
    `Unsupported test method ${method}`,
  )
  const segments = pathname.split('/')
  const paths = document.paths ?? {}
  const template = Object.keys(paths).find((path) => {
    const parts = path.split('/')

    return (
      parts.length === segments.length &&
      parts.every(
        (part, index) => part === segments[index] || /^\{[^}]+\}$/.test(part),
      )
    )
  })
  const operation = (paths[pathname] ?? (template && paths[template]))?.[method]
  assert.ok(
    operation,
    `Missing OpenAPI operation: ${request.method} ${pathname}`,
  )

  return operation
}

type DocumentedContent = Extract<
  ReturnType<typeof getDocumentedOperation>['requestBody'],
  { content: unknown }
>['content']

export function assertDocumentedResponse(
  request: Request,
  response: Response,
  body: unknown,
) {
  const operation = getDocumentedOperation(request)
  const documented = operation.responses?.[response.status]
  const label = `${operation.operationId} response ${response.status}`

  assert.ok(
    documented && 'content' in documented,
    `Missing OpenAPI content for ${label}`,
  )
  assertDocumentedPayload(documented.content, response.headers, body, label)
}

export function assertDocumentedRequest(request: Request, body: unknown) {
  const operation = getDocumentedOperation(request)
  const documented = operation.requestBody
  const label = `${operation.operationId} request`

  assert.ok(
    documented && 'content' in documented,
    `Missing OpenAPI content for ${label}`,
  )
  assertDocumentedPayload(documented.content, request.headers, body, label)
}

function assertDocumentedPayload(
  content: DocumentedContent | undefined,
  headers: Headers,
  body: unknown,
  label: string,
) {
  const mediaType = headers.get('content-type')?.split(';', 1)[0]

  assert.ok(mediaType, `Missing Content-Type for ${label}`)
  const media = content?.[mediaType]
  const schema = media && 'schema' in media ? media.schema : undefined
  assert.ok(
    schema !== undefined,
    `Missing OpenAPI ${mediaType} schema for ${label}`,
  )

  const validate = ajv.compile(schema)
  assert.ok(validate(body), `${label}: ${ajv.errorsText(validate.errors)}`)
}
