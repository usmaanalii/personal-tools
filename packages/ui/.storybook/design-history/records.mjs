import { globSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const text = z.string().trim().min(1)
const httpsUrl = z.url({ protocol: /^https$/ })
const evidenceFields = {
  id: slug,
  phase: z.enum(['baseline', 'alternative', 'final', 'review']),
  capturedAt: z.iso.datetime(),
  revision: z.string().regex(/^[a-f0-9]{40}$/),
  state: text,
  viewport: text,
  fixture: text,
  file: text,
  publication: z.enum(['approved', 'local']).optional(),
}
const evidenceSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...evidenceFields,
    kind: z.enum(['audit', 'critique']),
    command: text,
    skillVersion: text,
  }),
  z.strictObject({
    ...evidenceFields,
    kind: z.enum(['screenshot', 'mockup']),
    alt: text,
    caption: text.optional(),
  }),
])
const distinct = (values) => new Set(values).size === values.length

const reviewQuestion = z.strictObject({
  id: slug,
  title: text,
  question: text,
  evidence: z.array(slug).min(1).refine(distinct),
  options: z
    .array(z.strictObject({ id: slug, label: text, evidence: slug.optional() }))
    .min(2)
    .refine((options) => distinct(options.map(({ id }) => id))),
})

const recordSchema = z
  .strictObject({
    id: slug,
    title: text,
    domain: text,
    owner: text,
    target: text,
    date: z.iso.date(),
    status: z.enum([
      'proposed',
      'accepted',
      'implemented',
      'verified',
      'rejected',
      'superseded',
    ]),
    issue: httpsUrl,
    approval: httpsUrl.optional(),
    publication: z.enum(['approved', 'local']).optional(),
    evidence: z.array(evidenceSchema),
    review: z
      .array(reviewQuestion)
      .min(1)
      .refine((questions) => distinct(questions.map(({ id }) => id)))
      .optional(),
  })
  .refine(
    ({ status, approval }) => status !== 'accepted' || Boolean(approval),
    {
      path: ['approval'],
      message: 'Link the owner decision before marking the record accepted',
    },
  )

const recordGlobs = [
  'apps/prototype/**/design-history/*/record.json',
  'apps/workset/design-history/*/record.json',
  'packages/ui/src/**/design-history/*/record.json',
]

function getRecordFile(directory, reference, recordFile) {
  const path = join(directory, reference)
  const outside = () =>
    new Error(
      `${recordFile}: ${reference} must stay inside the record directory`,
    )

  if (!/^(?:[a-zA-Z0-9][\w.-]*\/)*[a-zA-Z0-9][\w.-]*$/.test(reference)) {
    throw outside()
  }

  const details = statSync(path, { throwIfNoEntry: false })

  if (!details?.isFile()) {
    throw new Error(`${recordFile}: ${reference} does not exist as a file`)
  }

  if (realpathSync(path) !== join(realpathSync(directory), reference)) {
    throw outside()
  }

  return { path, size: details.size }
}

function parseRecordJson(root, file) {
  const { path } = getRecordFile(root, file, file)
  const contents = readFileSync(path, 'utf8')

  try {
    return JSON.parse(contents)
  } catch (cause) {
    throw new Error(`${file}: Invalid JSON`, { cause })
  }
}

export function readDesignRecords(root) {
  const filesById = new Map()

  return globSync(recordGlobs, { cwd: root, exclude: ['**/node_modules/**'] })
    .sort()
    .map((file) => {
      const filename = join(root, file)
      const value = parseRecordJson(root, file)
      const parsed = recordSchema.safeParse(value)

      if (!parsed.success) {
        const issues = parsed.error.issues.map(
          ({ path, message }) => `${path.join('.') || 'record'}: ${message}`,
        )

        throw new Error(`${file}: ${issues.join('; ')}`)
      }

      const previousFile = filesById.get(parsed.data.id)

      if (previousFile) {
        throw new Error(
          `Duplicate record ID "${parsed.data.id}" in ${previousFile} and ${file}`,
        )
      }

      filesById.set(parsed.data.id, file)
      const directory = dirname(filename)
      const decisionFile = getRecordFile(directory, 'decision.md', file)
      const decision = readFileSync(decisionFile.path, 'utf8')
      const evidenceById = new Map()

      for (const evidence of parsed.data.evidence) {
        const previousEvidence = evidenceById.get(evidence.id)

        if (previousEvidence) {
          throw new Error(
            `${file}: Duplicate evidence ID "${evidence.id}" in ${previousEvidence} and ${evidence.file}`,
          )
        }

        evidenceById.set(evidence.id, evidence.file)

        const { size } = getRecordFile(directory, evidence.file, file)

        if (
          (evidence.kind === 'screenshot' || evidence.kind === 'mockup') &&
          size > 512 * 1024
        ) {
          throw new Error(`${file}: evidence ${evidence.file} exceeds 512 KiB`)
        }
      }

      return { metadata: parsed.data, directory, decision }
    })
}
