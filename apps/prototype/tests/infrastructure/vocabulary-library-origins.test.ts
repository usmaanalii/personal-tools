import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { getLibraryOrigin } from '../../quran-vocabulary/library/library-origin'
import {
  pageCount,
  qulPageSchema,
} from '../../src/features/mushaf/mushaf-pages'

test('links every QUL word occurrence to its actual edition page', () => {
  const mismatches = Array.from(
    { length: pageCount },
    (_, index) => index + 1,
  ).flatMap((page) => {
    const url = new URL(`../../public/qul/p${page}.json`, import.meta.url)
    const { lines } = qulPageSchema.parse(JSON.parse(readFileSync(url, 'utf8')))

    return lines.flatMap((line) =>
      line.type === 'ayah'
        ? line.tokens.flatMap(({ ref }) =>
            ref && getLibraryOrigin(ref).page !== page ? [ref] : [],
          )
        : [],
    )
  })

  expect(mismatches).toEqual([])
})
