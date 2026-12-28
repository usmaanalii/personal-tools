import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import { createHansWehrLookup } from '../../scripts/hans-wehr'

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
