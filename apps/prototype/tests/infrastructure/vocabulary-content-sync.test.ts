import { expect, test } from 'vitest'
import { buildContentSyncWords } from '../../scripts/vocabulary/content-sync.ts'

function buildSnapshots() {
  const arabic = 'بِسْمِ'

  return {
    arabic,
    core: {
      resource_group: 'quran_core',
      resource_id: 1,
      schema_version: 1,
      records: [
        {
          record_type: 'word',
          char_type_name: 'word',
          id: 42,
          location: '1:1:1',
        },
        { record_type: 'word', char_type_name: 'end', id: 43 },
      ],
    },
    uthmani: {
      resource_group: 'mushafs',
      resource_id: 4,
      schema_version: 1,
      records: [
        {
          record_type: 'mushaf_word',
          char_type_name: 'word',
          word_id: 42,
          text: arabic,
        },
        { record_type: 'mushaf_word', char_type_name: 'end', word_id: 43 },
      ],
    },
  }
}

test('returns Uthmani word text at the canonical Quran Core occurrence and skips verse markers', () => {
  const { arabic, core, uthmani } = buildSnapshots()

  const words = buildContentSyncWords(core, uthmani)

  expect(words).toEqual([{ chapter: 1, verse: 1, position: 1, arabic }])
})

test('rejects multiple Uthmani spellings for a single canonical word', () => {
  const { core, uthmani } = buildSnapshots()
  const duplicate = { ...uthmani.records[0], text: 'ٱللَّهِ' }
  const ambiguous = { ...uthmani, records: [...uthmani.records, duplicate] }

  expect(() => buildContentSyncWords(core, ambiguous)).toThrow(
    'Quran Foundation Content Sync word identities do not match',
  )
})
