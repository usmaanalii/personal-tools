import { createDocument } from 'zod-openapi'
import { mushafPaths } from './mushaf.mts'
import { assertOperationCoverage } from './operation-coverage.mts'
import { readerPaths, readerReferencePaths } from './quran-reader.mts'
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
    ...readerPaths,
    ...mushafPaths,
    ...(full ? { ...readerReferencePaths, ...signedInPaths } : {}),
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
      { name: 'Quran Reader', description: 'Shared Quran reading and search' },
      {
        name: 'Dictionaries',
        description: 'Shared dictionary and coverage lookups',
      },
      {
        name: 'Quran.com Mushaf',
        description: 'Shared Mushaf page publication',
      },
      ...(full
        ? [
            {
              name: 'Account Deletion',
              description: 'Shared account deletion',
            },
            {
              name: 'Quran Vocabulary Learning',
              description: 'Prototype-owned learned vocabulary',
            },
          ]
        : []),
    ],
    paths,
    ...(full && {
      components: {
        securitySchemes: {
          userBearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        },
      },
    }),
  })

  assertOperationCoverage(document.paths ?? {}, full ? 'full' : 'public')

  return document
}
