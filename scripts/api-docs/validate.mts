import {
  BaseResolver,
  createConfig,
  lintFromString,
} from '@redocly/openapi-core'

class LocalReferenceResolver extends BaseResolver {
  override async loadExternalRef(absoluteRef: string): Promise<never> {
    throw new Error(
      `OpenAPI references must be local to the document: ${absoluteRef}`,
    )
  }
}

export async function assertOpenApiStructure(source: string) {
  const config = await createConfig({
    rules: {
      struct: 'error',
      'no-unresolved-refs': 'error',
      'path-parameters-defined': 'error',
      'operation-operationId-unique': 'error',
      'security-defined': 'error',
      'no-invalid-media-type-examples': 'error',
    },
  })
  const problems = await lintFromString({
    source,
    config,
    externalRefResolver: new LocalReferenceResolver(),
  })
  const errors = problems.filter(({ severity }) => severity === 'error')

  if (errors.length) {
    throw new Error(
      errors
        .map(({ message, location }) => `${location[0]?.pointer}: ${message}`)
        .join('\n'),
    )
  }
}
