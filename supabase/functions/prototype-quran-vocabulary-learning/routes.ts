import {
  vocabularyLearnedWordsPath,
  vocabularyLearningFunction,
} from '../../../packages/api-contracts/src/quran-vocabulary.ts'

export const vocabularyLearningPaths = {
  library: { path: vocabularyLearnedWordsPath, method: 'GET' },
  status: { path: `${vocabularyLearnedWordsPath}/status`, method: 'POST' },
  learn: { path: `${vocabularyLearnedWordsPath}/{occurrence}`, method: 'PUT' },
  remove: {
    path: `${vocabularyLearnedWordsPath}/{occurrence}/removals`,
    method: 'POST',
  },
  undo: {
    path: `${vocabularyLearnedWordsPath}/{occurrence}/removals/{removalId}/undo`,
    method: 'POST',
  },
} as const

const functionPath = `/${vocabularyLearningFunction}`
const resourcePath = functionPath + vocabularyLearnedWordsPath
export const vocabularyLearningMethod = 'POST'

export function matchLearningResource(pathname: string) {
  const path = pathname.replace(/^\/functions\/v1\//, '/')

  if (path === '/' || path === functionPath || path === `${functionPath}/`) {
    return { operation: 'legacy', method: vocabularyLearningMethod } as const
  }

  if (path === functionPath + vocabularyLearningPaths.library.path) {
    return {
      operation: 'library',
      method: vocabularyLearningPaths.library.method,
    } as const
  }

  if (path === functionPath + vocabularyLearningPaths.status.path) {
    return {
      operation: 'status',
      method: vocabularyLearningPaths.status.method,
    } as const
  }

  if (!path.startsWith(`${resourcePath}/`)) return undefined

  const suffix = path.slice(resourcePath.length)
  const [, undoOccurrence, removalId] =
    /^\/([^/]+)\/removals\/([^/]+)\/undo$/.exec(suffix) ?? []

  if (undoOccurrence && removalId) {
    return {
      operation: 'undo',
      method: vocabularyLearningPaths.undo.method,
      occurrence: undoOccurrence,
      removalId,
    } as const
  }

  const removalOccurrence = /^\/([^/]+)\/removals$/.exec(suffix)?.[1]

  if (removalOccurrence) {
    return {
      operation: 'remove',
      method: vocabularyLearningPaths.remove.method,
      occurrence: removalOccurrence,
    } as const
  }

  const occurrence = /^\/([^/]+)$/.exec(suffix)?.[1]

  if (occurrence) {
    return {
      operation: 'learn',
      method: vocabularyLearningPaths.learn.method,
      occurrence,
    } as const
  }

  return undefined
}
