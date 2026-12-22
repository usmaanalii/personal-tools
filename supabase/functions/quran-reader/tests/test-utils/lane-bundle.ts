import { it } from 'vitest'
import { createBundledLaneReader, LaneIndexSchema } from '../../bundled-lane.ts'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function withLaneData(
  run: (
    reader: ReturnType<typeof createBundledLaneReader>,
    directory: string,
  ) => Promise<void>,
  {
    lemmas,
  }: {
    lemmas?: Record<string, string[]>
  } = {},
) {
  const directory = await mkdtemp(join(tmpdir(), 'lane-backend-'))
  try {
    const mappingPath = join(directory, 'reviewed-mappings.json')
    if (lemmas) {
      const mappings = LaneIndexSchema.parse(
        JSON.parse(
          await readFile(
            new URL(
              '../../../../../apps/prototype/data/lane/mappings.json',
              import.meta.url,
            ),
            'utf8',
          ),
        ),
      )
      await writeFile(
        mappingPath,
        JSON.stringify({
          ...mappings,
          lemmas: { ...mappings.lemmas, ...lemmas },
        }),
      )
    }
    execFileSync(
      'pnpm',
      [
        '--filter',
        'prototype',
        'lane:data',
        '--output',
        directory,
        ...(lemmas ? ['--mappings', mappingPath] : []),
      ],
      { stdio: 'pipe' },
    )
    await run(
      createBundledLaneReader(readFile, pathToFileURL(`${directory}/`)),
      directory,
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

export const itWithExpandedLane = it
  .extend<{ expandedLaneDirectory: string }>({
    expandedLaneDirectory: [
      // biome-ignore lint/correctness/noEmptyPattern: Vitest requires fixture dependencies to be destructured.
      async ({}, use) => {
        await withLaneData((_reader, directory) => use(directory))
      },
      { scope: 'file' },
    ],
  })
  .extend('laneReader', ({ expandedLaneDirectory }) =>
    createBundledLaneReader(
      readFile,
      pathToFileURL(`${expandedLaneDirectory}/`),
    ),
  )
