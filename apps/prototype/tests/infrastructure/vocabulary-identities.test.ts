import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { generateVocabulary } from '../../scripts/vocabulary/generate.ts'
import { loadVocabularyIndex } from '../../../../supabase/functions/prototype-vocabulary-identities/batch.ts'

test('generates the same private index and evidence twice from the pinned Mushaf and Corpus', async () => {
  const scratch = fileURLToPath(
    new URL('../../data/quran/vocabulary-private/', import.meta.url),
  )
  await mkdir(scratch, { recursive: true, mode: 0o700 })
  const directory = await mkdtemp(join(scratch, 'test-'))
  const first = join(directory, 'first')
  const second = join(directory, 'second')
  try {
    const summary = await generateVocabulary(first)
    await generateVocabulary(second)
    for (const file of [
      'index.json',
      'manifest.json',
      'report.json',
      'trace.json',
      'NOTICE.txt',
    ]) {
      expect(
        (await readFile(join(first, file))).equals(
          await readFile(join(second, file)),
        ),
      ).toBe(true)
    }
    expect(summary).toMatchObject({ occurrences: 77432, unresolved: 0 })
    const read = (name: string) => readFile(join(first, name), 'utf8')
    const { entries } = await loadVocabularyIndex(read)
    expect(entries['1:6:2']).toBe('صِرَٰط')
    expect(entries['1:7:1']).toBe(entries['1:6:2'])
    for (const ref of ['2:2:2', '2:44:8', '2:53:4', '2:85:25', '2:101:16']) {
      expect(entries[ref]).toBe('كِتَٰب')
    }
    expect(entries['2:59:4']).toBe('قَوْل')
    expect(entries['2:263:1']).toBe('قَوْلٞ')
    expect(entries['1:4:1']).toBe('مَٰلِك')
    expect(entries['114:2:1']).toMatch(/^مَلِك/u)
    expect(entries['2:180:11']).toBe('لِوَٰلِدَيْنِ')
    expect(entries['4:135:13']).toBe('وَٰلِدَيْنِ')
    expect(entries['2:233:1']).toBe('وَوَٰلِدَٰت')
    expect(entries['2:233:24']).toBe('وَٰلِدَةُۢ')
    expect(entries['2:285:22']).toBe('سَمِعْنَا')
    expect(entries['4:140:8']).toBe('سَمِعْتُمْ')
    expect(entries['2:171:9']).toBe('يَسْمَعُ')
    expect(entries['2:189:1']).toBe('يَسْـَٔلُونَكَ')
    expect(entries['26:176:3']).toBe('لْـَٔيْكَة')
    expect(entries['38:13:5']).toBe(entries['26:176:3'])
    expect(entries['2:2:7']).toContain('ّ')
    expect(entries['9:6:8']).toBe('يَسْمَعَ')
    expect(entries['2:181:3']).toBe('بَعْدَ')
    expect(entries['2:181:4']).toBe('مَا')
    expect(entries['2:181:5']).toBe('سَمِعَهُۥ')
    expect(entries['1:2:5']).toBeUndefined() // verse marker
    expect(entries['114:6:3']).toBeDefined()
    expect(JSON.parse(await read('report.json'))).toMatchObject({
      merges: expect.arrayContaining([expect.objectContaining({ key: 'صِرَٰط' })]),
      collisions: expect.arrayContaining([
        expect.objectContaining({
          reasons: expect.arrayContaining(['different_analyses']),
        }),
      ]),
    })
    await expect(
      loadVocabularyIndex(async (name) =>
        name === 'index.json' ? `${await read(name)} ` : read(name),
      ),
    ).rejects.toThrow('checksum mismatch')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}, 90000)
