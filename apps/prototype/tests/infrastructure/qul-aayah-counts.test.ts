import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { aayahCounts } from '../../src/features/mushaf/aayah-counts'
import {
  pageCount,
  qulPageSchema,
} from '../../src/features/mushaf/mushaf-pages'

test.each(['qul', 'qul-1405h'])(
  'local chapter bounds enumerate every aayah in %s in reading order',
  (directory) => {
    const refs = new Set<string>()
    for (let page = 1; page <= pageCount; page++) {
      const url = new URL(
        `../../public/${directory}/p${page}.json`,
        import.meta.url,
      )
      const { lines } = qulPageSchema.parse(
        JSON.parse(readFileSync(url, 'utf8')),
      )
      for (const line of lines) {
        if (line.type !== 'ayah') continue
        for (const { ref } of line.tokens)
          if (ref) refs.add(ref.slice(0, ref.lastIndexOf(':')))
      }
    }
    expect([...refs]).toEqual(
      aayahCounts.flatMap((count, i) =>
        Array.from({ length: count }, (_, v) => `${i + 1}:${v + 1}`),
      ),
    )
  },
)
