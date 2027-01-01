import { METHODS } from 'node:http'
import { createDocument, type oas31 } from 'zod-openapi'
import { mushafPaths } from './mushaf.mts'
import { assertOperationCoverage } from './operation-coverage.mts'
import { readerReferencePaths, readerTag } from './quran-reader.mts'
import { signedInPaths } from './signed-in.mts'

export function buildOpenApiDocument(
  scope: 'full' | 'public-candidate' | 'pages',
  revision?: string,
) {
  const full = scope === 'full'
  const localDescription = full
    ? 'Full local reference, including signed-in operations.'
    : 'Public read-only subset approved for GitHub Pages.'
  const paths = {
    ...readerReferencePaths,
    ...mushafPaths,
    ...(full ? signedInPaths : {}),
  }

  const document = createDocument({
    openapi: '3.1.0',
    info: {
      title: 'Personal Tools Edge Functions',
      version: '1.0.0',
      description:
        scope === 'pages'
          ? `Public read-only reference. Source revision: ${revision}.`
          : localDescription,
    },
    tags: [
      { name: readerTag, description: 'Shared Quran reading and search' },
      {
        name: 'Dictionaries',
        description: 'Shared dictionary and coverage lookups',
      },
      {
        name: 'Mushaf Reader',
        description: 'Shared Mushaf page publication',
      },
      ...(full
        ? [
            {
              name: 'Account Deletion',
              description: 'Shared account deletion',
            },
            {
              name: 'Quran Vocabulary Tracker',
              description: 'Prototype-owned learned vocabulary',
            },
          ]
        : []),
    ],
    paths,
    ...(full && {
      components: {
        securitySchemes: {
          researchBearer: {
            type: 'http',
            scheme: 'bearer',
            description: 'Private Hifz worker credential',
          },
          userBearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        },
      },
    }),
  })

  assertOperationCoverage(document.paths ?? {}, full ? 'full' : 'public')

  return document
}

export function selectOperations(
  document: ReturnType<typeof buildOpenApiDocument>,
  ids: readonly string[],
) {
  const paths = Object.entries(document.paths ?? {}).flatMap(([path, item]) => {
    const methods = Object.entries(item)
      .filter((entry): entry is [string, oas31.OperationObject] =>
        METHODS.includes(entry[0].toUpperCase()),
      )
      .filter(
        ([, operation]) =>
          operation.operationId && ids.includes(operation.operationId),
      )

    return methods.length ? [{ path, methods }] : []
  })
  const selected = paths.flatMap(({ methods }) =>
    methods.map(([, operation]) => operation),
  )
  const found = new Set(selected.map(({ operationId }) => operationId))
  const missing = ids.find((id) => !found.has(id))

  if (missing !== undefined) return { missing }

  const tags = new Set(selected.flatMap((operation) => operation.tags ?? []))
  const signedIn = selected.some((operation) => operation.security?.length)

  return {
    openapi: document.openapi,
    info: {
      ...document.info,
      description: 'Selected operations for local use.',
    },
    tags: document.tags?.filter(({ name }) => tags.has(name)),
    ...(signedIn && { components: document.components }),
    paths: Object.fromEntries(
      paths.map(({ path, methods }) => [path, Object.fromEntries(methods)]),
    ),
  }
}
