import { execFileSync } from 'node:child_process'
import { expect, test } from 'vitest'

test('the same save after 26 workouts reads 52 events cold and one when primed', () => {
  const output = execFileSync(
    process.execPath,
    [
      '--experimental-strip-types',
      '--expose-gc',
      'v3/rehearsal/benchmark.ts',
      '26',
    ],
    { encoding: 'utf8' },
  )

  expect(JSON.parse(output)).toMatchObject({
    workouts: 26,
    cold: {
      pages: 2,
      events: 52,
      writes: 1,
      elapsedMs: expect.any(Number),
      retainedBytes: expect.any(Number),
    },
    primed: {
      pages: 1,
      events: 1,
      writes: 1,
      elapsedMs: expect.any(Number),
      retainedBytes: expect.any(Number),
    },
  })
})
