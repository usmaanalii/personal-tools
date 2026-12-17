import { z } from 'zod'
import {
  type mushafPageSchema,
  type pageOneSchema,
  qcfV2PageCount,
} from '../../../packages/api-contracts/src/quran-com-mushaf.ts'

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
  page_number: id,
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
  verse_key: z.string().regex(/^[1-9]\d*:[1-9]\d*$/),
  position: id,
  location: z.string(),
})
type Token = Readonly<
  z.infer<typeof pageOneSchema>['lines'][number]['tokens'][number]
>
type Decoration = NonNullable<
  z.infer<typeof mushafPageSchema>['decorations']
>[number]

const chapterRow = z.object({
  chapter_number: id.max(114),
  name_arabic: z.string().min(1),
  bismillah_pre: z.boolean().optional(),
})

function records(payload: unknown, group: string, resource: number) {
  const snapshot = source.parse(payload)

  if (snapshot.resource_group !== group || snapshot.resource_id !== resource) {
    throw new Error('Unexpected Quran Foundation snapshot')
  }

  return snapshot.records
}

function projectPages(
  layoutSnapshot: unknown,
  hafsSnapshot: unknown,
  coreSnapshot: unknown,
  onlyPage?: number,
) {
  const layout = records(layoutSnapshot, 'mushafs', 1)
    .filter((record) => {
      const row = rowIdentity.parse(record)

      return (
        row.record_type === 'mushaf_word' &&
        (onlyPage === undefined || row.page_number === onlyPage)
      )
    })
    .map((row) => layoutRow.parse(row))
  const selectableRows = layout.filter((row) => row.char_type_name === 'word')
  const wordIds = new Set(selectableRows.map((row) => row.word_id))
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
        (onlyPage === undefined || wordIds.has(row.id))
      )
    })
    .map((row) => coreRow.parse(row))
  const hafsById = new Map(hafs.map((row) => [row.word_id, row]))
  const coreById = new Map(core.map((row) => [row.id, row]))

  if (
    selectableRows.length !== wordIds.size ||
    hafs.length !== wordIds.size ||
    core.length !== wordIds.size
  ) {
    throw new Error('Incomplete Quran Foundation word identities')
  }

  const pages = Map.groupBy(layout, (row) => row.page_number)

  return Array.from(pages.keys())
    .sort((a, b) => a - b)
    .map((number) => {
      const rows = pages.get(number) ?? []
      const orderedRows = rows.toSorted(
        (a, b) => a.position_in_page - b.position_in_page,
      )

      if (
        !orderedRows.every((row, index) => row.position_in_page === index + 1)
      ) {
        throw new Error('Incomplete Quran Foundation page positions')
      }

      const lines = Map.groupBy(orderedRows, (row) => row.line_number)

      return {
        number,
        lines: Array.from(lines, ([line, tokens]) => ({
          number: line,
          tokens: tokens.map((row): Token => {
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
              canonical.location !==
                `${canonical.verse_key}:${canonical.position}`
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
    })
}

export function buildMushafPages(
  layoutSnapshot: unknown,
  hafsSnapshot: unknown,
  coreSnapshot: unknown,
) {
  return projectPages(layoutSnapshot, hafsSnapshot, coreSnapshot)
}

export function buildMushafEdition(
  layoutSnapshot: unknown,
  hafsSnapshot: unknown,
  coreSnapshot: unknown,
) {
  const pages = buildMushafPages(layoutSnapshot, hafsSnapshot, coreSnapshot)

  if (
    pages.length !== qcfV2PageCount ||
    !pages.every((page, index) => page.number === index + 1)
  ) {
    throw new Error(
      `Quran Foundation Mushaf must cover all ${qcfV2PageCount} pages`,
    )
  }

  const chapters = new Map(
    records(coreSnapshot, 'quran_core', 1)
      .filter((record) => rowIdentity.parse(record).record_type === 'chapter')
      .map((record) => {
        const chapter = chapterRow.parse(record)

        return [chapter.chapter_number, chapter] as const
      }),
  )
  const rows = pages.flatMap((page) => {
    const lines = new Map(page.lines.map((line) => [line.number, line.tokens]))
    const lineCount = page.number <= 2 ? 8 : 15

    if (page.lines.some((line) => line.number > lineCount)) {
      throw new Error('Quran Foundation page exceeds its source line count')
    }

    return Array.from({ length: lineCount }, (_, index) => ({
      page: page.number,
      number: index + 1,
      tokens: lines.get(index + 1),
    }))
  })
  const decorationsByRowIndex = new Map<number, Decoration>()

  function place(
    index: number,
    decoration: Omit<Decoration, 'number'> & { arabic?: string },
  ) {
    const row = rows[index]

    if (!row || row.tokens || decorationsByRowIndex.has(index)) {
      throw new Error('Unexpected Quran Foundation chapter heading slot')
    }

    const { number } = row

    decorationsByRowIndex.set(
      index,
      decoration.kind === 'heading' && decoration.arabic
        ? { kind: 'heading', number, arabic: decoration.arabic }
        : { kind: 'basmallah', number },
    )
  }

  rows.forEach(({ tokens }, index) => {
    const first = tokens?.[0]
    const match =
      first?.kind === 'word' ? /^(\d+):1:1$/.exec(first.reference) : null

    if (!match) return

    const chapterNumber = Number(match[1])
    const chapter = chapters.get(chapterNumber)

    if (!chapter) throw new Error('Missing Quran Foundation chapter metadata')

    const basmallah =
      chapter.bismillah_pre ?? (chapterNumber !== 1 && chapterNumber !== 9)

    if (basmallah) place(index - 1, { kind: 'basmallah' })

    place(index - (basmallah ? 2 : 1), {
      kind: 'heading',
      arabic: chapter.name_arabic,
    })
  })

  const emptyRows = rows.filter(({ tokens }) => tokens === undefined)

  if (emptyRows.length !== decorationsByRowIndex.size) {
    throw new Error('Quran Foundation Mushaf contains unverified line gaps')
  }

  const decorations = Map.groupBy(
    Array.from(decorationsByRowIndex).sort(([a], [b]) => a - b),
    ([index]) => rows[index]?.page,
  )

  return pages.map((page) => ({
    ...page,
    decorations:
      decorations.get(page.number)?.map(([, decoration]) => decoration) ?? [],
  }))
}

export function buildPageOne(
  layoutSnapshot: unknown,
  hafsSnapshot: unknown,
  coreSnapshot: unknown,
) {
  const [page] = projectPages(layoutSnapshot, hafsSnapshot, coreSnapshot, 1)
  const tokens = page?.lines.flatMap((line) => line.tokens)

  if (
    !page ||
    tokens?.length !== 36 ||
    tokens.filter((token) => token.kind === 'word').length !== 29 ||
    !tokens.every(
      (token) => token.kind === 'end' || /^1:[1-7]:/.test(token.reference),
    )
  ) {
    throw new Error('Incomplete Quran Foundation page 1')
  }

  return { lines: page.lines }
}
