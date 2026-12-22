import { METHODS } from 'node:http'
import type { createDocument } from 'zod-openapi'
import { vocabularyLearningFunction } from '../../packages/api-contracts/src/quran-vocabulary.ts'
import { accountDeletionMethod } from '../../supabase/functions/account-deletion/handler.ts'
import { accountDeletionOperationPaths } from '../../supabase/functions/account-deletion/http.ts'
import {
  vocabularyLearningMethod,
  vocabularyLearningPaths,
} from '../../supabase/functions/prototype-quran-vocabulary-learning/routes.ts'
import {
  mushafReadMethod,
  mushafReadPaths,
} from '../../supabase/functions/quran-com-mushaf/read.ts'
import {
  readerReadMethod,
  readerReadPaths,
  readerV3Paths,
} from '../../supabase/functions/quran-reader/routes.ts'

const publicOperations = [
  ...readerReadPaths.map(
    (path) => `${readerReadMethod} /functions/v1/quran-reader/${path}`,
  ),
  ...Object.values(mushafReadPaths).map(
    (path) => `${mushafReadMethod} /functions/v1/quran-com-mushaf${path}`,
  ),
]
const signedInOperations = [
  `${accountDeletionMethod} /functions/v1/account-deletion`,
  ...Object.values(accountDeletionOperationPaths).map(
    (path) => `${accountDeletionMethod} /functions/v1${path}`,
  ),
  `${vocabularyLearningMethod} /functions/v1/${vocabularyLearningFunction}`,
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
    ...(scope === 'full'
      ? [
          ...readerV3Paths.map(
            (path) => `${readerReadMethod} /functions/v1/quran-reader/${path}`,
          ),
          ...signedInOperations,
        ]
      : []),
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
