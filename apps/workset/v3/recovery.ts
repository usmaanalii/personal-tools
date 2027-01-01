import { z } from 'zod'
import { validateBackup, validateRecords } from '../backup.ts'
import { draftSchema } from '../draft.ts'
import { journalSchema } from './journal.ts'

const archiveSchema = z.strictObject({
  singleton: z.strictObject({
    revision: z.int().nonnegative(),
    settings: z.record(z.string(), z.json()),
    seed: z.string().nullable(),
  }),
  imported: z.array(
    z.strictObject({
      id: z.string().min(1),
      position: z.int(),
      record: z.record(z.string(), z.json()),
    }),
  ),
  journal: journalSchema,
})

const deviceSchema = z.strictObject({
  draft: draftSchema.nullable(),
  sync: z
    .strictObject({
      revision: z.int().nonnegative(),
      dirty: z.boolean(),
      base: z.unknown().transform(validateRecords).optional(),
    })
    .optional(),
})

export function restoreRecovery(value: unknown) {
  return z
    .strictObject({
      version: z.literal(3),
      records: z.unknown().transform(validateRecords),
      device: deviceSchema,
      archive: archiveSchema.optional(),
    })
    .parse(value)
}

export function buildRecovery(
  backup: unknown,
  device: z.input<typeof deviceSchema>,
  archive?: z.input<typeof archiveSchema>,
) {
  return restoreRecovery({
    version: 3,
    records: validateBackup(backup),
    device,
    archive,
  })
}
