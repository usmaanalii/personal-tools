import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import {
  createHansWehrLookup,
  buildHansWehrCopy,
} from '../../scripts/hans-wehr'

function buildDictionary() {
  const database = new DatabaseSync(':memory:')
  onTestFinished(() => database.close())

  database.exec(`
    CREATE TABLE dictionary(id INTEGER, word TEXT, definition TEXT, is_root INTEGER, parent_id INTEGER);
    INSERT INTO dictionary VALUES
      (1, 'كتب', 'write <b>II</b>', 1, 1),
      (2, 'كتاب', 'book', 0, 1),
      (3, 'كتاب', 'school', 0, 1),
      (4, 'مكتب', 'desk', 0, 1),
      (5, 'رحم', 'mercy', 1, 5),
      (6, 'مشرق', 'east', 0, 4);
  `)

  return database
}

it('exports every dictionary row for one account and leaves invalid root links empty', () => {
  const database = buildDictionary()
  const owner = '11111111-1111-4111-8111-111111111111'

  const rows = buildHansWehrCopy(database, owner).trimEnd().split('\n')

  expect(rows).toHaveLength(6)
  expect(rows[0]).toBe(`${owner}\t1\tكتب\twrite II\tكتب\tكتب`)
  expect(rows[5]).toBe(`${owner}\t6\tمشرق\teast\tمشرق\t\\N`)
})

it('returns both كتاب headwords before the other entries under كتب in source order', () => {
  const lookup = createHansWehrLookup(buildDictionary())

  const entries = lookup({ lemma: 'كِتَٰب', root: 'كتب' })

  expect(entries).toEqual([
    { id: 2, word: 'كتاب', definition: 'book', match: 'headword' },
    { id: 3, word: 'كتاب', definition: 'school', match: 'headword' },
    { id: 1, word: 'كتب', definition: 'write II', match: 'root' },
    { id: 4, word: 'مكتب', definition: 'desk', match: 'root' },
  ])
})
