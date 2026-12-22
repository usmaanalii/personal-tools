import type { ZodOpenApiPathsObject } from 'zod-openapi'
import { accountDeletionPaths } from './account-deletion.mts'
import { learnedWordPaths } from './vocabulary-learning.mts'

export const signedInPaths = {
  ...learnedWordPaths,
  ...accountDeletionPaths,
} satisfies ZodOpenApiPathsObject
