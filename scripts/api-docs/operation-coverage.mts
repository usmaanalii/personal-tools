import { METHODS } from 'node:http'
import { researchPath } from '../../supabase/functions/prototype-hifz-research/route.ts'
import type { createDocument } from 'zod-openapi'
import { vocabularyLearningFunction } from '../../packages/api-contracts/src/quran-vocabulary.ts'
import { accountDeletionMethod } from '../../supabase/functions/account-deletion/handler.ts'
import { accountDeletionOperationPaths } from '../../supabase/functions/account-deletion/http.ts'
import { vocabularyLearningPaths } from '../../supabase/functions/prototype-quran-vocabulary-tracker/routes.ts'
import {
  mushafReadMethod,
  mushafReadPath,
} from '../../supabase/functions/mushaf-reader/read.ts'
import {
  readerReadMethod,
  readerV3Paths,
} from '../../supabase/functions/quran-reader/routes.ts'

const publicOperations = [
  ...readerV3Paths.map(
    (path) => `${readerReadMethod} /functions/v1/quran-reader/${path}`,
  ),
  `${mushafReadMethod} /functions/v1/mushaf-reader${mushafReadPath}`,
]
const signedInOperations = [
  `POST /functions/v1${researchPath}`,
  ...Object.values(accountDeletionOperationPaths).map(
    (path) => `${accountDeletionMethod} /functions/v1${path}`,
  ),
  ...Object.values(vocabularyLearningPaths).map(
    ({ method, path }) =>
      `${method} /functions/v1/${vocabularyLearningFunction}${path}`,
  ),
]

export function assertOperationCoverage(
  paths: NonNullable<ReturnType<typeof createDocument>['paths']>,
  scope: 'full' | 'public',
) {
  const routed = new Set([
    ...publicOperations,
    ...(scope === 'full' ? signedInOperations : []),
  ])
  const documented = new Set(
    Object.entries(paths).flatMap(([path, item]) =>
      Object.keys(item)
        .map((key) => key.toUpperCase())
        .filter((method) => METHODS.includes(method))
        .map((method) => `${method} ${path}`),
    ),
  )
  const errors = [
    ...Array.from(
      routed.difference(documented),
      (operation) => `Missing OpenAPI operation: ${operation}`,
    ),
    ...Array.from(
      documented.difference(routed),
      (operation) => `Unrouted OpenAPI operation: ${operation}`,
    ),
  ]

  if (errors.length) throw new Error(errors.join('\n'))
}
