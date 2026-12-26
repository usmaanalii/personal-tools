import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const unzip = promisify(execFile)
const sourceArchive = fileURLToPath(
  new URL(
    '../../data/quran/source/quranic-corpus-morphology-0.4.zip',
    import.meta.url,
  ),
)
const sourceArchiveSha256 =
  'fda26f87cc58b42fc992a3ad666a562805b636f34bcecb46326d048337ca7999'

export const pinnedFoundationReference = fileURLToPath(
  new URL('../../data/quran/foundation-chapters-1-2.json', import.meta.url),
)

export function sha256(value: string | Uint8Array) {
  return createHash('sha256').update(value).digest('hex')
}

export async function readPinnedCorpus(
  archive = sourceArchive,
  checksumError = 'Source checksum mismatch',
) {
  const zipSha256 = sha256(await readFile(archive))

  if (zipSha256 !== sourceArchiveSha256) {
    throw new Error(checksumError)
  }

  const { stdout: text } = await unzip('unzip', ['-p', archive], {
    encoding: 'utf8',
    maxBuffer: 10_000_000,
  })

  return { text, zipSha256 }
}
