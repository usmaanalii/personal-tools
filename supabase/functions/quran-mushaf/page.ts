import { z } from 'zod'

const id = z.number().int().positive()
const source = z.object({
  resource_group: z.string(),
  resource_id: id,
  schema_version: z.literal(1),
  records: z.array(z.unknown()),
})
const rowIdentity = z.object({
  record_type: z.string(),
  page_number: id.optional(),
  word_id: id.nullable().optional(),
  id: id.optional(),
  char_type_name: z.string().optional(),
})
const layoutRow = z.object({
  word_id: id,
  verse_id: id,
  line_number: id.max(15),
  position_in_page: id,
  position_in_verse: id,
  char_type_name: z.enum(['word', 'end']),
  text: z.string().min(1),
})
const hafsRow = z.object({
  word_id: id,
  verse_id: id,
  position_in_verse: id,
  text: z.string().regex(/[\u0621-\u063a\u0641-\u064a\u0671]/u),
})
const coreRow = z.object({
  id,
  verse_id: id,
  verse_key: z.string().regex(/^1:[1-7]$/),
  position: id,
  location: z.string(),
})
const tokenSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('word'),
    reference: z.string(),
    glyph: z.string().min(1),
    arabic: z.string().min(1),
  }),
  z.object({
    kind: z.literal('end'),
    glyph: z.string().min(1),
    verseNumber: id,
  }),
])

export const pageOneSchema = z.object({
  lines: z.array(
    z.object({
      number: id.max(15),
      tokens: z.array(tokenSchema),
    }),
  ),
})

type Token = Readonly<z.infer<typeof tokenSchema>>

function records(payload: unknown, group: string, resource: number) {
  const snapshot = source.parse(payload)

  if (snapshot.resource_group !== group || snapshot.resource_id !== resource) {
    throw new Error('Unexpected Quran Foundation snapshot')
  }

  return snapshot.records
}

export function buildPageOne(
  layoutSnapshot: unknown,
  hafsSnapshot: unknown,
  coreSnapshot: unknown,
) {
  const layout = records(layoutSnapshot, 'mushafs', 1)
    .filter((record) => {
      const row = rowIdentity.parse(record)

      return row.record_type === 'mushaf_word' && row.page_number === 1
    })
    .map((row) => layoutRow.parse(row))
    .toSorted((a, b) => a.position_in_page - b.position_in_page)
  const selectable = layout.filter((row) => row.char_type_name === 'word')
  const wordIds = new Set(selectable.map((row) => row.word_id))
  const hafs = records(hafsSnapshot, 'mushafs', 5)
    .filter((record) => {
      const row = rowIdentity.parse(record)

      return (
        row.record_type === 'mushaf_word' &&
        row.char_type_name === 'word' &&
        row.word_id != null &&
        wordIds.has(row.word_id)
      )
    })
    .map((row) => hafsRow.parse(row))
  const core = records(coreSnapshot, 'quran_core', 1)
    .filter((record) => {
      const row = rowIdentity.parse(record)

      return (
        row.record_type === 'word' &&
        row.char_type_name === 'word' &&
        row.id !== undefined &&
        wordIds.has(row.id)
      )
    })
    .map((row) => coreRow.parse(row))
  const hafsById = new Map(hafs.map((row) => [row.word_id, row]))
  const coreById = new Map(core.map((row) => [row.id, row]))

  if (
    layout.length !== 36 ||
    !layout.every((row, index) => row.position_in_page === index + 1) ||
    wordIds.size !== 29 ||
    selectable.length !== wordIds.size ||
    hafs.length !== 29 ||
    core.length !== 29
  ) {
    throw new Error('Incomplete Quran Foundation page 1')
  }

  const lines = Map.groupBy(layout, (row) => row.line_number)

  return {
    lines: Array.from(lines, ([number, rows]) => ({
      number,
      tokens: rows.map((row): Token => {
        if (row.char_type_name === 'end') {
          return { kind: 'end', glyph: row.text, verseNumber: row.verse_id }
        }

        const readable = hafsById.get(row.word_id)
        const canonical = coreById.get(row.word_id)

        if (
          !readable ||
          !canonical ||
          readable.verse_id !== row.verse_id ||
          canonical.verse_id !== row.verse_id ||
          readable.position_in_verse !== row.position_in_verse ||
          canonical.position !== row.position_in_verse ||
          canonical.location !== `${canonical.verse_key}:${canonical.position}`
        ) {
          throw new Error('Quran Foundation word identities do not match')
        }

        return {
          kind: 'word',
          reference: canonical.location,
          glyph: row.text,
          arabic: readable.text,
        }
      }),
    })),
  }
}
