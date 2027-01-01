import { vocabularyFlag } from './vercel.mjs'

export const vocabulary = {
  id: 'vocabulary',
  flag: vocabularyFlag,
  secret: 'QURAN_VOCABULARY_ORIGINS',
  emptyValue: 'https://disabled.invalid',
}

export const cleanupFeatures = [vocabulary]
