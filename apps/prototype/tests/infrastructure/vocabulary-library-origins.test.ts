import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { getLibraryOrigin } from '../../quran-vocabulary-tracker/library/library-origin'
import {
  pageCount,
  qulPageSchema,
} from '../../src/features/mushaf/mushaf-pages'

test('returns page 121 for 5:77:1 by default', () => {
  expect(getLibraryOrigin('5:77:1').page).toBe(121)
})

test.each(['qul', 'qul-1405h'] as const)(
  'links every %s word occurrence to its actual edition page',
  (directory) => {
    const mismatches = Array.from(
      { length: pageCount },
      (_, index) => index + 1,
    ).flatMap((page) => {
      const url = new URL(
        `../../public/${directory}/p${page}.json`,
        import.meta.url,
      )
      const { lines } = qulPageSchema.parse(
        JSON.parse(readFileSync(url, 'utf8')),
      )

      return lines.flatMap((line) =>
        line.type === 'ayah'
          ? line.tokens.flatMap(({ ref }) =>
              ref &&
              getLibraryOrigin(
                ref,
                directory === 'qul' ? 'qul-1421h' : directory,
              ).page !== page
                ? [ref]
                : [],
            )
          : [],
      )
    })

    expect(mismatches).toEqual([])
  },
)
