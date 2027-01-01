import { z } from 'zod'
import { validateBackup, validateRecords } from '../backup.ts'
import { draftSchema } from '../draft.ts'
import { journalSchema } from './journal.ts'
import {
  restoreSource,
  receiptSchema,
  reconcileSource,
  storedImportSchema,
} from './migration.ts'

const archiveSchema = z.strictObject({
  singleton: z.strictObject({
    revision: z.int().nonnegative(),
    settings: z.record(z.string(), z.json()),
    seed: z.string().nullable(),
  }),
  imported: storedImportSchema.array(),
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
      imports: receiptSchema
        .array()
        .refine(
          (items) =>
            new Set(items.map(({ digest }) => digest)).size === items.length,
          'Duplicate import receipt',
        )
        .optional(),
    })
    .parse(value)
}

export function buildRecovery(
  backup: unknown,
  device: z.input<typeof deviceSchema>,
  archive?: z.input<typeof archiveSchema>,
  imports?: readonly z.input<typeof receiptSchema>[],
) {
  return restoreRecovery({
    version: 3,
    records: validateBackup(backup),
    device,
    archive,
    ...(imports && { imports }),
  })
}

export async function restoreImports(
  value: unknown,
  seed: z.output<typeof receiptSchema>['file'],
) {
  const { records, imports = [], archive } = restoreRecovery(value)
  const sources = await Promise.all(imports.map(restoreSource))

  return reconcileSource(records, seed, sources.flat(), archive?.imported)
}
