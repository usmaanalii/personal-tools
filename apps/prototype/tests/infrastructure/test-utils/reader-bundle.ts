import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it } from 'vitest'

export function createReaderBundleTest(
  prefix: string,
  build: (output: string) => void | Promise<void>,
) {
  return it.extend<{ output: string }>({
    output: [
      // biome-ignore lint/correctness/noEmptyPattern: Vitest requires fixture dependencies to be destructured.
      async ({}, use) => {
        const output = await mkdtemp(join(tmpdir(), prefix))

        try {
          await build(output)
          await use(output)
        } finally {
          await rm(output, { recursive: true, force: true })
        }
      },
      { scope: 'file' },
    ],
  })
}
