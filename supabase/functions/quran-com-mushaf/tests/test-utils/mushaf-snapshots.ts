import { buildPageOne } from '../../page.ts'

export function buildSnapshot(
  { resourceGroup, resourceId }: { resourceGroup: string; resourceId: number },
  records: unknown[],
) {
  return {
    resource_group: resourceGroup,
    resource_id: resourceId,
    schema_version: 1,
    records,
  }
}

export function buildPageSources() {
  const counts = [4, 4, 2, 3, 4, 3, 9]
  const arabic = 'كَلِمَةٌ'
  const layout = counts.flatMap((count, row) => {
    const verse = row + 1
    const start = counts.slice(0, row).reduce((sum, words) => sum + words, 0)

    return Array.from({ length: count + 1 }, (_, word) => ({
      record_type: 'mushaf_word',
      page_number: 1,
      line_number: row + 2,
      position_in_page: start + row + word + 1,
      verse_id: verse,
      position_in_verse: word + 1,
      word_id: start + word + 1,
      char_type_name: word < count ? 'word' : 'end',
      text: String.fromCodePoint(0xfc41 + start + row + word),
    }))
  })
  const words = layout.filter((row) => row.char_type_name === 'word')
  const hafs = words.map((row) => ({
    ...row,
    text: arabic,
  }))
  const core = words.map((row) => ({
    record_type: 'word',
    char_type_name: 'word',
    id: row.word_id,
    verse_id: row.verse_id,
    verse_key: `1:${row.verse_id}`,
    position: row.position_in_verse,
    location: `1:${row.verse_id}:${row.position_in_verse}`,
  }))

  return { arabic, layout, words, hafs, core }
}

export function buildRetainedFixture() {
  const { layout, hafs, core } = buildPageSources()
  const layoutSnapshot = buildSnapshot(
    { resourceGroup: 'mushafs', resourceId: 1 },
    layout,
  )
  const hafsSnapshot = buildSnapshot(
    { resourceGroup: 'mushafs', resourceId: 5 },
    hafs,
  )
  const coreSnapshot = buildSnapshot(
    { resourceGroup: 'quran_core', resourceId: 1 },
    core,
  )

  return {
    layoutSnapshot,
    hafsSnapshot,
    coreSnapshot,
    previous: {
      checkpoint: 'previous-checkpoint',
      page: buildPageOne(layoutSnapshot, hafsSnapshot, coreSnapshot),
    },
  }
}

export function buildEditionFixture() {
  const opening = buildPageSources()
  const arabicName = 'النساء'
  const other = Array.from({ length: 603 }, (_, index) => {
    const page = index + 2
    const first = page === 2 ? 3 : page === 77 ? 2 : 1
    const last = page === 2 ? 8 : page === 76 ? 14 : 15

    return Array.from({ length: last - first + 1 }, (_, offset) => {
      const line = first + offset
      const id = page * 100 + line
      const startsChapter = offset === 0 && (page === 2 || page === 77)
      const verseId = startsChapter ? id : id + 200_000
      const reference = startsChapter ? (page === 2 ? '2:1' : '4:1') : `3:${id}`

      return { page, line, id, offset, verseId, reference }
    })
  }).flat()
  const layout = other.map(({ page, line, id, offset, verseId }) => ({
    record_type: 'mushaf_word',
    page_number: page,
    line_number: line,
    word_id: id,
    verse_id: verseId,
    position_in_page: offset + 1,
    position_in_verse: 1,
    char_type_name: 'word',
    text: '\uFC41',
  }))
  const core = other.map(({ id, verseId, reference }) => ({
    record_type: 'word',
    id,
    verse_id: verseId,
    verse_key: reference,
    position: 1,
    location: `${reference}:1`,
    char_type_name: 'word',
  }))

  return {
    arabicName,
    layoutSnapshot: buildSnapshot({ resourceGroup: 'mushafs', resourceId: 1 }, [
      ...opening.layout,
      ...layout,
    ]),
    hafsSnapshot: buildSnapshot({ resourceGroup: 'mushafs', resourceId: 5 }, [
      ...opening.hafs,
      ...layout.map((row) => ({ ...row, text: opening.arabic })),
    ]),
    coreSnapshot: buildSnapshot(
      { resourceGroup: 'quran_core', resourceId: 1 },
      [
        ...opening.core,
        ...core,
        {
          record_type: 'chapter',
          chapter_number: 1,
          name_arabic: 'الفاتحة',
          bismillah_pre: false,
        },
        {
          record_type: 'chapter',
          chapter_number: 2,
          name_arabic: 'البقرة',
          bismillah_pre: true,
        },
        {
          record_type: 'chapter',
          chapter_number: 4,
          name_arabic: arabicName,
          bismillah_pre: true,
        },
      ],
    ),
  }
}
