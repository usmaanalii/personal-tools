import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { reviewedMufradatEntries } from '../../data/mufradat/reviewed-entries.test-data'

const importer = fileURLToPath(
  new URL(
    '../../../../supabase/functions/quran-reader/assets/scripts/quran-data/import-mufradat.py',
    import.meta.url,
  ),
)

async function importedFiles(
  directory: string,
  relative = '',
): Promise<{ path: string; bytes: Buffer }[]> {
  const entries = await readdir(join(directory, relative), {
    withFileTypes: true,
  })
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(relative, entry.name)
      if (entry.isDirectory()) return importedFiles(directory, path)
      return [{ path, bytes: await readFile(join(directory, path)) }]
    }),
  )
  return files
    .flat()
    .toSorted((first, second) => first.path.localeCompare(second.path))
}

it('refuses to write browser notices over reference data', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-stale-browser-'))
  try {
    await writeFile(join(output, 'index.json'), 'backend data')
    expect(() =>
      execFileSync(
        'python3',
        [importer, '--notices-only', '--output', output],
        { stdio: 'pipe' },
      ),
    ).toThrow(/Move reference assets out of the browser notices directory/)
    expect(await readFile(join(output, 'index.json'), 'utf8')).toBe(
      'backend data',
    )
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})

it('writes only attribution notices for the browser', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-notices-'))
  try {
    execFileSync('python3', [importer, '--notices-only', '--output', output])
    expect(await readdir(output)).toEqual(['NOTICE.txt'])
    expect(await readFile(join(output, 'NOTICE.txt'), 'utf8')).toContain(
      'CC BY-NC-SA 4.0',
    )
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})

it('rejects a modified source before writing any assets', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mufradat-corrupt-'))
  try {
    const source = join(directory, 'source.txt')
    await writeFile(source, 'unreviewed source')
    expect(() =>
      execFileSync(
        'python3',
        [importer, '--source', source, '--output', join(directory, 'output')],
        { stdio: 'pipe' },
      ),
    ).toThrow(/Source checksum mismatch/)
    expect(await readdir(directory)).toEqual(['source.txt'])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it('records the pinned source, licence and checksums of the generated files', async () => {
  const output = await mkdtemp(join(tmpdir(), 'mufradat-provenance-'))
  try {
    execFileSync('python3', [importer, '--output', output])
    const manifest: unknown = JSON.parse(
      await readFile(join(output, 'manifest.json'), 'utf8'),
    )
    const files = [
      'index.json',
      'NOTICE.txt',
      ...reviewedMufradatEntries.map((entry) => `entries/${entry.id}.json`),
    ]
    const hashes = await Promise.all(
      files.map(async (path) => [
        path,
        createHash('sha256')
          .update(await readFile(join(output, path)))
          .digest('hex'),
      ]),
    )
    expect(manifest).toEqual({
      sourceId: '0502RaghibIsbahani.Mufradat.JK001150-ara1',
      commit: '6290621b58e063ed1aa47ffd0a6fc1630191e7cb',
      sourceSha256:
        '925bfcafa3cfe5ec467f7ac8c2b13228f8c34fc725b792c2d27e077fc17a88f9',
      licence: 'CC BY-NC-SA 4.0',
      files: Object.fromEntries(hashes),
    })
    expect(await readFile(join(output, 'NOTICE.txt'), 'utf8')).toContain(
      'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    )
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})

it('produces identical files in independent imports', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mufradat-reproducibility-'))
  try {
    const first = join(directory, 'first')
    const second = join(directory, 'second')
    execFileSync('python3', [importer, '--output', first])
    execFileSync('python3', [importer, '--output', second])
    const files = await importedFiles(first)
    expect(files.map((file) => file.path)).toContain('manifest.json')
    expect(await importedFiles(second)).toEqual(files)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
