import { z } from 'zod'
import { validateBackup, validateRecords } from '../backup.ts'
import { draftSchema } from '../draft.ts'
import { equal } from '../sync.ts'
import { getTraining, journalSchema, receive } from './journal.ts'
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

export async function restoreRollback(value: unknown, feed: unknown) {
  const snapshot = restoreRecovery(value)
  const { archive } = snapshot

  if (!archive) throw new Error('Missing archive')

  await Promise.all((snapshot.imports ?? []).map(restoreSource))

  const { cursor, events } = z
    .strictObject({
      cursor: z.int().nonnegative(),
      events: z.array(z.unknown()),
    })
    .parse(feed)
  const { accepted: receipts } = journalSchema.parse({ accepted: events })

  if (receipts.length !== cursor) throw new Error('Incomplete journal')

  const { accepted } = archive.journal

  if (!equal(accepted, receipts.slice(0, accepted.length)))
    throw new Error('Journal history differs from snapshot')

  validateChain([...accepted, ...archive.journal.pending])
  validateChain(receipts)

  const journal = receive(archive.journal, receipts.slice(accepted.length))
  getTraining(journal)

  return { ...snapshot, archive: { ...archive, journal } }
}

function validateChain(receipts: z.output<typeof journalSchema>['accepted']) {
  const latest = new Map<string, string>()

  for (const { id, changes } of receipts) {
    for (const { key, base } of changes) {
      if (base === id || base !== (latest.get(key) ?? null))
        throw new Error('Invalid base')

      latest.set(key, id)
    }
  }
}

export async function restoreImports(
  value: unknown,
  seed: z.output<typeof receiptSchema>['file'],
) {
  const { records, imports = [], archive } = restoreRecovery(value)
  const sources = await Promise.all(imports.map(restoreSource))

  return reconcileSource(records, seed, sources.flat(), archive?.imported)
}
