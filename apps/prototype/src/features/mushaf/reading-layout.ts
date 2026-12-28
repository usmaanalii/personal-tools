import { z } from 'zod'

export const layoutSchema = z.enum(['strict', 'adaptive'])
export type ReadingLayout = z.infer<typeof layoutSchema>
export const layoutNames = { strict: 'Strict Mushaf', adaptive: 'Adaptive' }
