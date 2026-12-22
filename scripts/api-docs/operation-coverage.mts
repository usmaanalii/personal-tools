import { METHODS } from 'node:http'
import type { createDocument } from 'zod-openapi'
import { accountDeletionMethod } from '../../supabase/functions/account-deletion/handler.ts'
import { vocabularyLearningMethod } from '../../supabase/functions/prototype-quran-vocabulary-learning/endpoint.ts'
import {
  mushafReadMethod,
  mushafReadPaths,
} from '../../supabase/functions/quran-com-mushaf/read.ts'
import {
  chapterCataloguePath,
  readerReadMethod,
  readerReadPaths,
} from '../../supabase/functions/quran-reader/routes.ts'

const publicOperations = [
  ...readerReadPaths
    .filter((path) => path !== chapterCataloguePath)
    .map((path) => `${readerReadMethod} /functions/v1/quran-reader/${path}`),
  ...Object.values(mushafReadPaths).map(
    (path) => `${mushafReadMethod} /functions/v1/quran-com-mushaf${path}`,
  ),
]
const signedInOperations = [
  `${accountDeletionMethod} /functions/v1/account-deletion`,
  `${vocabularyLearningMethod} /functions/v1/prototype-quran-vocabulary-learning`,
]

export function assertOperationCoverage(
  paths: NonNullable<ReturnType<typeof createDocument>['paths']>,
  scope: 'full' | 'public',
) {
  const routed = new Set([
    ...publicOperations,
    ...(scope === 'full'
      ? [
          `${readerReadMethod} /functions/v1/quran-reader/${chapterCataloguePath}`,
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
