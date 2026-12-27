import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { it } from 'vitest'

export async function withMufradatData(
  run: (directory: string) => Promise<void>,
) {
  const directory = await mkdtemp(join(tmpdir(), 'mufradat-backend-'))

  try {
    execFileSync('python3', [
      fileURLToPath(
        new URL(
          '../../assets/scripts/quran-data/import-mufradat.py',
          import.meta.url,
        ),
      ),
      '--output',
      directory,
    ])
    await run(directory)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

export const itWithReleaseMufradat = it.extend<{ releaseDirectory: string }>({
  releaseDirectory: [
    // biome-ignore lint/correctness/noEmptyPattern: Vitest requires fixture dependencies to be destructured.
    async ({}, use) => {
      const directory = await mkdtemp(join(tmpdir(), 'mufradat-release-'))

      try {
        execFileSync(
          'pnpm',
          [
            '--filter',
            'edge-functions',
            'mufradat:data',
            '--output',
            directory,
          ],
          { stdio: 'pipe' },
        )
        await use(directory)
      } finally {
        await rm(directory, { recursive: true, force: true })
      }
    },
    { scope: 'file' },
  ],
})

export const itWithMufradat = it.extend<{ directory: string }>({
  directory: [
    // biome-ignore lint/correctness/noEmptyPattern: Vitest requires fixture dependencies to be destructured.
    async ({}, use) => withMufradatData(use),
    { scope: 'file' },
  ],
})
